import "server-only";
import argon2 from "argon2";
import { createHash, createHmac, randomBytes, randomInt } from "node:crypto";
import type { PoolClient } from "pg";
import { db, rateLimitDb } from "./db";

export class AuthError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = "AuthError";
  }
}

export const normalizeEmail = (value: string) => value.trim().toLowerCase();
export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

function otpHash(email: string, otp: string) {
  const pepper = process.env.OTP_PEPPER;
  if (!pepper) throw new AuthError(503, "Email verification is not configured yet.");
  return createHmac("sha256", pepper).update(email + ":" + otp).digest("hex");
}

export async function hashPassword(password: string) {
  return argon2.hash(password, { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
}

export async function verifyPassword(hash: string, password: string) {
  try { return await argon2.verify(hash, password); } catch { return false; }
}

export async function rateLimit(key: string, limit: number, windowSeconds: number) {
  const windowStart = Math.floor(Date.now() / (windowSeconds * 1000)) * windowSeconds;
  // Use the pool outside the caller's transaction so denied attempts still persist
  // even when the surrounding authentication transaction rolls back.
  const result = await rateLimitDb.query(
    `INSERT INTO auth_rate_limits(bucket_key, window_start, attempts)
     VALUES ($1, to_timestamp($2), 1)
     ON CONFLICT(bucket_key, window_start)
     DO UPDATE SET attempts = auth_rate_limits.attempts + 1
     RETURNING attempts`,
    [sha256(key), windowStart],
  );
  if (Number(result.rows[0]?.attempts ?? 0) > limit) {
    throw new AuthError(429, "Too many attempts. Please try again later.");
  }
}

async function sendOtpEmail(email: string, otp: string, purpose: "registration" | "password_reset") {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM ?? process.env.EMAIL_FROM;
  if (!apiKey || !from) throw new AuthError(503, "Email delivery is not configured yet.");
  const subject = purpose === "registration" ? "Verify your BDGRAM email" : "Reset your BDGRAM password";
  const action = purpose === "registration" ? "complete your registration" : "reset your password";
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: [email],
      subject,
      text: `Your BDGRAM verification code is ${otp}. Use it to ${action}. It expires in 24 hours. If you did not request this, you can ignore this email.`,
    }),
    cache: "no-store",
  });
  if (!response.ok) throw new AuthError(502, "We could not send the email. Please try again later.");
}

export async function issueOtp(
  client: PoolClient,
  email: string,
  purpose: "registration" | "password_reset",
) {
  // One atomic lock and one shared 24-hour limit across both OTP purposes.
  await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [email]);
  const recent = await client.query(
    `SELECT expires_at, consumed_at FROM email_otps
     WHERE email_normalized = $1 AND created_at > now() - interval '24 hours'
     ORDER BY created_at DESC LIMIT 1`,
    [email],
  );
  if (recent.rowCount) {
    const active = recent.rows[0].consumed_at === null && new Date(recent.rows[0].expires_at).getTime() > Date.now();
    throw new AuthError(429, active
      ? "A valid OTP was already sent to this email. Please use that code; a new email cannot be sent for 24 hours."
      : "An OTP email was already sent to this address within the last 24 hours. Please try again later.");
  }

  const otp = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await client.query(
    `INSERT INTO email_otps(email_normalized, purpose, otp_hash, expires_at)
     VALUES ($1, $2, $3, now() + interval '24 hours')`,
    [email, purpose, otpHash(email, otp)],
  );
  await sendOtpEmail(email, otp, purpose);
}

export async function createSession(client: PoolClient, userId: string, request: Request) {
  const token = randomBytes(32).toString("base64url");
  const forwardedFor = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  const userAgent = request.headers.get("user-agent") ?? "";
  await client.query(
    `INSERT INTO user_sessions(user_id, token_hash, ip_hash, user_agent, expires_at)
     VALUES ($1, $2, $3, $4, now() + interval '30 days')`,
    [userId, sha256(token), forwardedFor ? sha256(forwardedFor) : null, userAgent.slice(0, 500)],
  );
  return token;
}

export function setSessionCookie(response: Response, token: string) {
  // NextResponse exposes cookies; keep this helper's type generic for route handlers.
  const nextResponse = response as Response & { cookies: { set: (name: string, value: string, options: object) => void } };
  nextResponse.cookies.set("bdgram_session", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function getSessionUser(token: string | undefined) {
  if (!token) return null;
  const result = await db.query(
    `SELECT u.id, u.email, u.display_name, u.username, s.id AS session_id
     FROM user_sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.revoked_at IS NULL
       AND s.expires_at > now() AND u.disabled_at IS NULL AND u.email_verified_at IS NOT NULL
     LIMIT 1`,
    [sha256(token)],
  );
  return result.rows[0] ?? null;
}

export async function consumeOtp(client: PoolClient, email: string, purpose: "registration" | "password_reset", otp: string) {
  const result = await client.query(
    `UPDATE email_otps SET consumed_at = now()
     WHERE id = (
       SELECT id FROM email_otps
       WHERE email_normalized = $1 AND purpose = $2 AND otp_hash = $3
         AND consumed_at IS NULL AND expires_at > now()
       ORDER BY created_at DESC LIMIT 1
       FOR UPDATE
     )
     RETURNING id`,
    [email, purpose, otpHash(email, otp)],
  );
  return result.rowCount === 1;
}

export async function withTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

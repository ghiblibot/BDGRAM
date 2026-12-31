import { NextResponse } from "next/server";
import { AuthError, consumeOtp, hashPassword, normalizeEmail, rateLimit, withTransaction } from "@/lib/server/auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = normalizeEmail(String(body.email ?? ""));
    const otp = String(body.otp ?? "").trim();
    const password = String(body.password ?? "");
    const confirmPassword = String(body.confirmPassword ?? "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{6}$/.test(otp)) throw new AuthError(400, "Enter your email and six-digit recovery code.");
    if (password.length < 12 || password.length > 128) throw new AuthError(400, "Password must be at least 12 characters.");
    if (password !== confirmPassword) throw new AuthError(400, "Passwords do not match.");
    const reset = await withTransaction(async client => {
      const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
      await rateLimit(client, `reset-ip:${ip}`, 20, 900);
      await rateLimit(client, `reset:${email}`, 5, 900);
      const passwordHash = await hashPassword(password);
      const consumed = await consumeOtp(client, email, "password_reset", otp);
      if (!consumed) return false;
      const updated = await client.query("UPDATE users SET password_hash=$2, updated_at=now() WHERE email_normalized=$1 AND email_verified_at IS NOT NULL RETURNING id", [email, passwordHash]);
      if (!updated.rowCount) return false;
      await client.query("UPDATE user_sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL", [updated.rows[0].id]);
      return true;
    });
    if (!reset) throw new AuthError(400, "The recovery code is invalid, expired, or already used.");
    return NextResponse.json({ ok: true, message: "Password updated. Please sign in again." });
  } catch (error) {
    const status = error instanceof AuthError ? error.status : 500;
    return NextResponse.json({ ok: false, message: status === 500 ? "Password reset is temporarily unavailable." : (error instanceof Error ? error.message : "Request failed.") }, { status });
  }
}

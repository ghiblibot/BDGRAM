import { NextResponse } from "next/server";
import { AuthError, createSession, hashPassword, normalizeEmail, rateLimit, setSessionCookie, withTransaction } from "@/lib/server/auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = normalizeEmail(String(body.email ?? ""));
    const displayName = String(body.displayName ?? "").trim();
    const password = String(body.password ?? "");
    const confirmPassword = String(body.confirmPassword ?? "");
    const adultConfirmed = body.adultConfirmed === true;
    const accepted = body.acceptedPolicies === true;

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new AuthError(400, "Enter a valid email address.");
    if (displayName.length < 2 || displayName.length > 60) throw new AuthError(400, "Display name must be 2–60 characters.");
    if (password.length < 12 || password.length > 128) throw new AuthError(400, "Password must be at least 12 characters.");
    if (password !== confirmPassword) throw new AuthError(400, "Passwords do not match.");
    if (!adultConfirmed) throw new AuthError(400, "You must confirm that you are 18 or older.");
    if (!accepted) throw new AuthError(400, "You must accept the required BDGRAM policies.");
    const token = await withTransaction(async client => {
      const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
      await rateLimit(`register-ip:${ip}`, 20, 3600);
      await rateLimit(`register:${email}`, 5, 3600);
      const passwordHash = await hashPassword(password);
      const existing = await client.query("SELECT id, email_verified_at FROM users WHERE email_normalized = $1 FOR UPDATE", [email]);
      let userId: string;
      if (existing.rowCount) {
        if (existing.rows[0].email_verified_at) throw new AuthError(409, "An account with this email already exists.");
        userId = existing.rows[0].id;
        await client.query("UPDATE users SET display_name=$2, password_hash=$3, is_adult_confirmed=TRUE, email_verified_at=COALESCE(email_verified_at, now()), updated_at=now() WHERE id=$1", [userId, displayName, passwordHash]);
      } else {
        const created = await client.query(
          `INSERT INTO users(email,email_normalized,password_hash,display_name,is_adult_confirmed,email_verified_at)
           VALUES($1,$1,$2,$3,TRUE,now()) RETURNING id`,
          [email, passwordHash, displayName],
        );
        userId = created.rows[0].id;
      }
      for (const policy of ["terms", "privacy", "community_guidelines", "security_notice"]) {
        await client.query(
          "INSERT INTO policy_acceptances(user_id,policy_key,policy_version) VALUES($1,$2,'2026-12') ON CONFLICT DO NOTHING",
          [userId, policy],
        );
      }
      return await createSession(client, userId, request);
    });
    const response = NextResponse.json({ ok: true, message: "Your BDGRAM account is ready. No OTP is required." }, { status: 201 });
    setSessionCookie(response, token);
    return response;
  } catch (error) {
    const status = error instanceof AuthError ? error.status : 500;
    const message = error instanceof Error ? error.message : "Registration failed.";
    return NextResponse.json({ ok: false, message: status === 500 ? "Registration is temporarily unavailable." : message }, { status });
  }
}

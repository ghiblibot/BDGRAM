import { NextResponse } from "next/server";
import { AuthError, issueOtp, normalizeEmail, rateLimit, withTransaction } from "@/lib/server/auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = normalizeEmail(String(body.email ?? ""));
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AuthError(400, "Enter a valid email address.");
    await withTransaction(async client => {
      await rateLimit(client, `forgot:${email}`, 5, 3600);
      const user = await client.query("SELECT id FROM users WHERE email_normalized=$1 AND email_verified_at IS NOT NULL AND disabled_at IS NULL LIMIT 1", [email]);
      if (user.rowCount) await issueOtp(client, email, "password_reset");
    });
    return NextResponse.json({ ok: true, message: "If the account is eligible, a recovery email will be sent. Check your inbox." });
  } catch (error) {
    const status = error instanceof AuthError ? error.status : 500;
    return NextResponse.json({ ok: false, message: status === 500 ? "Password recovery is temporarily unavailable." : (error instanceof Error ? error.message : "Request failed.") }, { status });
  }
}

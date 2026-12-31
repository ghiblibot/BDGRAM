import { NextResponse } from "next/server";
import { AuthError, issueOtp, normalizeEmail, rateLimit, withTransaction } from "@/lib/server/auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = normalizeEmail(String(body.email ?? ""));
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AuthError(400, "Enter a valid email address.");
    await withTransaction(async client => {
      const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
      await rateLimit(client, `forgot-ip:${ip}`, 20, 3600);
      await rateLimit(client, `forgot:${email}`, 5, 3600);
      const user = await client.query("SELECT id FROM users WHERE email_normalized=$1 AND email_verified_at IS NOT NULL AND disabled_at IS NULL LIMIT 1", [email]);
      if (user.rowCount) await issueOtp(client, email, "password_reset");
    });
    return NextResponse.json({ ok: true, message: "If the account is eligible, a recovery email will be sent. Check your inbox." });
  } catch (error) {
    const status = error instanceof AuthError ? error.status : 500;
    if (status === 429) return NextResponse.json({ ok: true, message: "If the account is eligible, a recovery email will be sent. If you requested a code within the last 24 hours, use the existing code or wait for the limit to reset." });
    return NextResponse.json({ ok: false, message: status === 500 ? "Password recovery is temporarily unavailable." : (error instanceof Error ? error.message : "Request failed.") }, { status });
  }
}

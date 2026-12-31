import { NextResponse } from "next/server";
import { AuthError, consumeOtp, normalizeEmail, rateLimit, withTransaction } from "@/lib/server/auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = normalizeEmail(String(body.email ?? ""));
    const otp = String(body.otp ?? "").trim();
    if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email) || email.length > 254 || !/^\\d{6}$/.test(otp)) {
      throw new AuthError(400, "Enter your email and six-digit verification code.");
    }
    const verified = await withTransaction(async client => {
      const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
      await rateLimit(client, `verify-ip:${ip}`, 20, 900);
      await rateLimit(client, `verify-email:${email}`, 10, 900);
      const consumed = await consumeOtp(client, email, "registration", otp);
      if (!consumed) return false;
      const updated = await client.query(
        "UPDATE users SET email_verified_at=now(), updated_at=now() WHERE email_normalized=$1 AND email_verified_at IS NULL RETURNING id",
        [email],
      );
      return updated.rowCount === 1;
    });
    if (!verified) throw new AuthError(400, "The code is invalid, expired, or already used.");
    return NextResponse.json({ ok: true, message: "Email verified. You can now sign in." });
  } catch (error) {
    const status = error instanceof AuthError ? error.status : 500;
    return NextResponse.json({
      ok: false,
      message: status === 500 ? "Verification is temporarily unavailable." : (error instanceof Error ? error.message : "Request failed."),
    }, { status });
  }
}

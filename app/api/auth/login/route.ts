import { NextResponse } from "next/server";
import { AuthError, createSession, normalizeEmail, rateLimit, verifyPassword, withTransaction, setSessionCookie } from "@/lib/server/auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = normalizeEmail(String(body.email ?? ""));
    const password = String(body.password ?? "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password) throw new AuthError(400, "Enter your email and password.");
    const result = await withTransaction(async client => {
      const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
      await rateLimit(client, `login-ip:${ip}`, 30, 900);
      await rateLimit(client, `login:${email}`, 10, 900);
      const found = await client.query(
        "SELECT id,password_hash,email_verified_at FROM users WHERE email_normalized=$1 AND disabled_at IS NULL LIMIT 1",
        [email],
      );
      if (!found.rowCount || !found.rows[0].email_verified_at || !(await verifyPassword(found.rows[0].password_hash, password))) {
        throw new AuthError(401, "Email or password is incorrect.");
      }
      const token = await createSession(client, found.rows[0].id, request);
      return token;
    });
    const response = NextResponse.json({ ok: true, message: "Signed in successfully." });
    setSessionCookie(response, result);
    return response;
  } catch (error) {
    const status = error instanceof AuthError ? error.status : 500;
    return NextResponse.json({ ok: false, message: status === 500 ? "Sign in is temporarily unavailable." : (error instanceof Error ? error.message : "Request failed.") }, { status });
  }
}

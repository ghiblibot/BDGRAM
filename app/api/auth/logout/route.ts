import { NextResponse } from "next/server";
import { sha256 } from "@/lib/server/auth";
import { db } from "@/lib/server/db";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const cookie = request.headers.get("cookie") ?? "";
  const token = cookie.split(";").map(part => part.trim()).find(part => part.startsWith("bdgram_session="))?.slice("bdgram_session=".length);
  if (token) {
    await db.query("UPDATE user_sessions SET revoked_at=now() WHERE token_hash=$1 AND revoked_at IS NULL", [sha256(decodeURIComponent(token))]);
  }
  const response = NextResponse.json({ ok: true });
  response.cookies.set("bdgram_session", "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
  return response;
}

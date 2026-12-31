import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/server/auth";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const cookie = request.headers.get("cookie") ?? "";
    const token = cookie.split(";").map(part => part.trim()).find(part => part.startsWith("bdgram_session="))?.slice("bdgram_session=".length);
    const user = await getSessionUser(token ? decodeURIComponent(token) : undefined);
    if (!user) return NextResponse.json({ ok: false, user: null }, { status: 401 });
    return NextResponse.json({ ok: true, user });
  } catch {
    return NextResponse.json({ ok: false, message: "Session lookup is temporarily unavailable." }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await db.query("SELECT 1");
    return NextResponse.json({ ok: true, service: "bdgram-web" }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ ok: false, service: "bdgram-web" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

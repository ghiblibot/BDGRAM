import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { getCotFromRequest } from "@/lib/server/cot-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function GET(request: Request) {
  const cot = await getCotFromRequest(request);
  if (!cot) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });

  const url = new URL(request.url);
  const rawOffset = url.searchParams.get("offset");
  const rawLimit = url.searchParams.get("limit") ?? "100";
  const rawTimeout = url.searchParams.get("timeout") ?? "0";
  const offset = rawOffset === null ? null : Number(rawOffset);
  const limit = Number(rawLimit);
  const timeout = Number(rawTimeout);

  if ((offset !== null && (!Number.isSafeInteger(offset) || offset < 0)) ||
      !Number.isInteger(limit) || limit < 1 || limit > 100 ||
      !Number.isInteger(timeout) || timeout < 0 || timeout > 25) {
    return NextResponse.json({ ok: false, error: "offset must be a non-negative integer, limit 1–100, timeout 0–25." }, { status: 400 });
  }

  // An offset acknowledges all earlier updates, matching the familiar
  // long-polling contract. A short bounded poll avoids tying up server workers.
  if (offset !== null) {
    await db.query("DELETE FROM cot_updates WHERE cot_id=$1 AND update_id < $2", [cot.id, offset]);
  }

  const deadline = Date.now() + timeout * 1000;
  let rows: Array<{ update_id: string; payload: Record<string, unknown> }> = [];
  do {
    const result = await db.query(
      "SELECT update_id, payload FROM cot_updates WHERE cot_id=$1 ORDER BY update_id ASC LIMIT $2",
      [cot.id, limit],
    );
    rows = result.rows;
    if (rows.length || Date.now() >= deadline) break;
    await sleep(Math.min(500, Math.max(50, deadline - Date.now())));
  } while (Date.now() < deadline);

  const updates = rows.map((row) => ({
    update_id: Number(row.update_id),
    ...(row.payload ?? {}),
  }));
  return NextResponse.json({ ok: true, result: updates });
}

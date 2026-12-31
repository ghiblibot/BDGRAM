import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { getRequestUser } from "@/lib/server/request-user";
import { AuthError, rateLimit } from "@/lib/server/auth";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ ok: false, message: "Sign in required." }, { status: 401 });
  const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 80);
  const result = await db.query(
    `SELECT u.id, u.display_name, u.username, COALESCE(c.display_label, '') AS display_label
     FROM user_contacts c
     JOIN users u ON u.id=c.contact_user_id
     WHERE c.owner_id=$1 AND u.disabled_at IS NULL AND u.email_verified_at IS NOT NULL
       AND ($2 = '' OR u.display_name ILIKE '%' || $2 || '%' OR u.username ILIKE '%' || $2 || '%' OR c.display_label ILIKE '%' || $2 || '%')
     ORDER BY COALESCE(NULLIF(c.display_label,''),u.display_name) ASC
     LIMIT 100`,
    [user.id, q],
  );
  return NextResponse.json({ ok: true, contacts: result.rows });
}

export async function POST(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ ok: false, message: "Sign in required." }, { status: 401 });
  try {
    await rateLimit(`contacts-add:${user.id}`, 30, 3600);
    const body = await request.json();
    const username = String(body.username ?? "").trim().replace(/^@/, "");
    if (!/^[A-Za-z0-9_]{5,32}$/.test(username)) return NextResponse.json({ ok: false, message: "Enter a valid username." }, { status: 400 });
    const found = await db.query(
      `SELECT id, display_name, username FROM users
       WHERE lower(username)=lower($1) AND id<>$2 AND disabled_at IS NULL AND email_verified_at IS NOT NULL
       LIMIT 1`,
      [username, user.id],
    );
    if (!found.rowCount) return NextResponse.json({ ok: false, message: "Verified user not found." }, { status: 404 });
    const peer = found.rows[0];
    const blocked = await db.query(
      "SELECT 1 FROM user_blocks WHERE (blocker_id=$1 AND blocked_id=$2) OR (blocker_id=$2 AND blocked_id=$1) LIMIT 1",
      [user.id, peer.id],
    );
    if (blocked.rowCount) return NextResponse.json({ ok: false, message: "This contact cannot be added." }, { status: 403 });
    await db.query(
      "INSERT INTO user_contacts(owner_id,contact_user_id) VALUES($1,$2) ON CONFLICT DO NOTHING",
      [user.id, peer.id],
    );
    return NextResponse.json({ ok: true, contact: peer }, { status: 201 });
  } catch (error) {
    const status = error instanceof AuthError ? error.status : 500;
    return NextResponse.json({ ok: false, message: error instanceof AuthError ? error.message : "Could not add contact." }, { status });
  }
}

export async function DELETE(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ ok: false, message: "Sign in required." }, { status: 401 });
  try {
    const body = await request.json();
    const contactUserId = String(body.contactUserId ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(contactUserId)) return NextResponse.json({ ok: false, message: "Invalid contact." }, { status: 400 });
    await db.query("DELETE FROM user_contacts WHERE owner_id=$1 AND contact_user_id=$2", [user.id, contactUserId]);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, message: "Could not remove contact." }, { status: 500 });
  }
}

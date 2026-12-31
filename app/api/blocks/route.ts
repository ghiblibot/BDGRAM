import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { AuthError, rateLimit } from "@/lib/server/auth";
import { getRequestUser } from "@/lib/server/request-user";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ ok: false, message: "Sign in required." }, { status: 401 });
  const result = await db.query(
    `SELECT u.id,u.display_name,u.username,b.created_at
     FROM user_blocks b JOIN users u ON u.id=b.blocked_id
     WHERE b.blocker_id=$1 ORDER BY b.created_at DESC LIMIT 200`,
    [user.id],
  );
  return NextResponse.json({ ok: true, blockedUsers: result.rows });
}

export async function POST(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ ok: false, message: "Sign in required." }, { status: 401 });
  try {
    await rateLimit(`blocks-add:${user.id}`, 30, 3600);
    const body = await request.json();
    const username = String(body.username ?? "").trim().replace(/^@/, "");
    if (!/^[A-Za-z0-9_]{5,32}$/.test(username)) return NextResponse.json({ ok: false, message: "Enter a valid username." }, { status: 400 });
    const peer = await db.query(
      "SELECT id,display_name,username FROM users WHERE lower(username)=lower($1) AND id<>$2 AND disabled_at IS NULL LIMIT 1",
      [username,user.id],
    );
    if (!peer.rowCount) return NextResponse.json({ ok: false, message: "User not found." }, { status: 404 });
    await db.query(
      "INSERT INTO user_blocks(blocker_id,blocked_id) VALUES($1,$2) ON CONFLICT DO NOTHING",
      [user.id,peer.rows[0].id],
    );
    await db.query("DELETE FROM user_contacts WHERE owner_id=$1 AND contact_user_id=$2", [user.id,peer.rows[0].id]);
    return NextResponse.json({ ok: true, blockedUser: peer.rows[0] }, { status: 201 });
  } catch (error) {
    const status = error instanceof AuthError ? error.status : 500;
    return NextResponse.json({ ok: false, message: error instanceof AuthError ? error.message : "Could not block user." }, { status });
  }
}

export async function DELETE(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ ok: false, message: "Sign in required." }, { status: 401 });
  try {
    const body = await request.json();
    const blockedUserId = String(body.blockedUserId ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(blockedUserId)) return NextResponse.json({ ok: false, message: "Invalid user." }, { status: 400 });
    await db.query("DELETE FROM user_blocks WHERE blocker_id=$1 AND blocked_id=$2", [user.id,blockedUserId]);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, message: "Could not unblock user." }, { status: 500 });
  }
}

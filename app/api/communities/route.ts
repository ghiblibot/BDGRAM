import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { getRequestUser } from "@/lib/server/request-user";
import { AuthError, rateLimit, withTransaction } from "@/lib/server/auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ ok: false, message: "Sign in required." }, { status: 401 });
  try {
    await rateLimit(`community-create:${user.id}`, 10, 3600);
    const body = await request.json();
    const kind = String(body.kind ?? "group");
    const title = String(body.title ?? "").trim();
    const usernames = Array.isArray(body.usernames) ? body.usernames.map((v: unknown) => String(v).trim().replace(/^@/, "").toLowerCase()) : [];
    if (!["group", "supergroup", "channel"].includes(kind)) return NextResponse.json({ ok: false, message: "Choose a valid community type." }, { status: 400 });
    if (title.length < 2 || title.length > 100) return NextResponse.json({ ok: false, message: "Community name must be 2–100 characters." }, { status: 400 });
    if (usernames.length > 199 || usernames.some((v: string) => !/^[a-z0-9_]{5,32}$/.test(v)) || new Set(usernames).size !== usernames.length) {
      return NextResponse.json({ ok: false, message: "Add up to 199 unique, valid usernames." }, { status: 400 });
    }
    const peers = usernames.length ? await db.query(
      "SELECT id, username FROM users WHERE lower(username)=ANY($1::text[]) AND id<>$2 AND disabled_at IS NULL AND email_verified_at IS NOT NULL",
      [usernames, user.id],
    ) : { rows: [], rowCount: 0 };
    if (peers.rows.length !== usernames.length) return NextResponse.json({ ok: false, message: "One or more members were not found or are not verified." }, { status: 404 });
    const peerIds = peers.rows.map((p: {id:string}) => p.id);
    if (peerIds.length) {
      const blocked = await db.query(
        "SELECT 1 FROM user_blocks WHERE (blocker_id=$1 AND blocked_id=ANY($2::uuid[])) OR (blocked_id=$1 AND blocker_id=ANY($2::uuid[])) LIMIT 1",
        [user.id, peerIds],
      );
      if (blocked.rowCount) return NextResponse.json({ ok: false, message: "A selected member cannot be added." }, { status: 403 });
    }
    const conversationId = await withTransaction(async client => {
      const created = await client.query(
        "INSERT INTO conversations(kind,title,created_by,is_public) VALUES($1,$2,$3,FALSE) RETURNING id",
        [kind, title, user.id],
      );
      const id = created.rows[0].id as string;
      await client.query(
        "INSERT INTO conversation_members(conversation_id,user_id,role) VALUES($1,$2,'owner')",
        [id, user.id],
      );
      for (const peerId of peerIds) {
        await client.query(
          "INSERT INTO conversation_members(conversation_id,user_id,role) VALUES($1,$2,$3)",
          [id, peerId, kind === "channel" ? "subscriber" : "member"],
        );
      }
      return id;
    });
    return NextResponse.json({ ok: true, conversationId, kind, title }, { status: 201 });
  } catch (error) {
    const status = error instanceof AuthError ? error.status : 500;
    return NextResponse.json({ ok: false, message: error instanceof AuthError ? error.message : "Could not create the community." }, { status });
  }
}

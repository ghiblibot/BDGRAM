import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { getRequestUser } from "@/lib/server/request-user";
import { withTransaction } from "@/lib/server/auth";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ ok: false, message: "Sign in required." }, { status: 401 });
  const savedExists = await db.query("SELECT 1 FROM conversations WHERE kind='saved' AND created_by=$1 LIMIT 1", [user.id]);
  if (!savedExists.rowCount) {
    await withTransaction(async client => {
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", ["saved-messages:"+user.id]);
      const existing = await client.query("SELECT id FROM conversations WHERE kind='saved' AND created_by=$1 LIMIT 1", [user.id]);
      if (!existing.rowCount) {
        const created = await client.query("INSERT INTO conversations(kind,title,created_by) VALUES('saved','Saved Messages',$1) RETURNING id", [user.id]);
        await client.query("INSERT INTO conversation_members(conversation_id,user_id,role) VALUES($1,$2,'owner')", [created.rows[0].id,user.id]);
      }
    });
  }
  const includeArchived = new URL(request.url).searchParams.get("archived") === "1";
  const result = await db.query(
    `SELECT c.id, c.kind, c.title, c.username, c.avatar_media_id, c.updated_at, mine.archived_at, mine.pinned_at, mine.muted_until, mine.role AS my_role, f.id AS folder_id,
            CASE WHEN c.kind = 'direct' THEN peer.display_name ELSE COALESCE(c.title, 'Untitled conversation') END AS display_name,
            CASE WHEN c.kind = 'direct' THEN peer.username ELSE c.username END AS display_username,
            latest.body AS last_message, latest.created_at AS last_message_at,
            COALESCE(unread.unread_count, 0)::int AS unread_count
     FROM conversation_members mine
     JOIN conversations c ON c.id = mine.conversation_id
     LEFT JOIN conversation_folder_items fi ON fi.conversation_id=c.id AND fi.user_id=mine.user_id
     LEFT JOIN conversation_folders f ON f.id=fi.folder_id AND f.user_id=mine.user_id
     LEFT JOIN LATERAL (
       SELECT u.display_name, u.username
       FROM conversation_members other_member
       JOIN users u ON u.id = other_member.user_id
       WHERE other_member.conversation_id = c.id AND other_member.user_id <> $1
       ORDER BY other_member.joined_at LIMIT 1
     ) peer ON c.kind = 'direct'
     LEFT JOIN LATERAL (
       SELECT m.body, m.created_at FROM messages m
       WHERE m.conversation_id = c.id AND m.deleted_at IS NULL
       ORDER BY m.created_at DESC LIMIT 1
     ) latest ON TRUE
     LEFT JOIN LATERAL (
       SELECT COUNT(*) AS unread_count FROM messages m
       WHERE m.conversation_id = c.id AND m.sender_id <> $1 AND m.deleted_at IS NULL
         AND (mine.last_read_message_id IS NULL OR m.created_at > COALESCE(
           (SELECT read_message.created_at FROM messages read_message WHERE read_message.id = mine.last_read_message_id),
           '-infinity'::timestamptz))
     ) unread ON TRUE
     WHERE mine.user_id = $1 AND (mine.archived_at IS NOT NULL) = $2::boolean
     ORDER BY (mine.pinned_at IS NOT NULL) DESC, COALESCE(latest.created_at, c.updated_at) DESC
     LIMIT 100`,
    [user.id, includeArchived],
  );
  return NextResponse.json({ ok: true, conversations: result.rows });
}

export async function POST(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ ok: false, message: "Sign in required." }, { status: 401 });
  try {
    const body = await request.json();
    const username = String(body.username ?? "").trim().replace(/^@/, "");
    if (!/^[A-Za-z0-9_]{5,32}$/.test(username)) return NextResponse.json({ ok: false, message: "Enter a valid username." }, { status: 400 });
    const result = await db.query(
      `SELECT id, display_name, username FROM users
       WHERE lower(username) = lower($1) AND id <> $2 AND disabled_at IS NULL AND email_verified_at IS NOT NULL LIMIT 1`,
      [username, user.id],
    );
    if (!result.rowCount) return NextResponse.json({ ok: false, message: "User not found." }, { status: 404 });
    const peer = result.rows[0];
    const blocked = await db.query(
      "SELECT 1 FROM user_blocks WHERE (blocker_id=$1 AND blocked_id=$2) OR (blocker_id=$2 AND blocked_id=$1) LIMIT 1",
      [user.id, peer.id],
    );
    if (blocked.rowCount) return NextResponse.json({ ok: false, message: "This conversation cannot be started." }, { status: 403 });
    const conversationId = await withTransaction(async client => {
      const lockKey = [user.id, peer.id].sort().join(":");
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [lockKey]);
      const existing = await client.query(
        `SELECT mine.conversation_id AS id FROM conversation_members mine
         JOIN conversations c ON c.id=mine.conversation_id AND c.kind='direct'
         JOIN conversation_members other_member ON other_member.conversation_id=c.id AND other_member.user_id=$2
         WHERE mine.user_id=$1 LIMIT 1`,
        [user.id, peer.id],
      );
      if (existing.rowCount) return existing.rows[0].id as string;
      const created = await client.query(
        "INSERT INTO conversations(kind, created_by) VALUES('direct',$1) RETURNING id",
        [user.id],
      );
      const id = created.rows[0].id as string;
      await client.query(
        "INSERT INTO conversation_members(conversation_id,user_id,role) VALUES ($1,$2,'member'),($1,$3,'member')",
        [id, user.id, peer.id],
      );
      return id;
    });
    return NextResponse.json({ ok: true, conversationId, peer });
  } catch {
    return NextResponse.json({ ok: false, message: "Could not create the conversation." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ ok: false, message: "Sign in required." }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const conversationId = String(body.conversationId ?? "");
  const action = String(body.action ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(conversationId) || !["archive","unarchive","pin","unpin","mute","unmute"].includes(action)) {
    return NextResponse.json({ ok: false, message: "Invalid conversation action." }, { status: 400 });
  }
  const membership = await db.query("SELECT 1 FROM conversation_members WHERE conversation_id=$1 AND user_id=$2", [conversationId,user.id]);
  if (!membership.rowCount) return NextResponse.json({ ok: false, message: "Conversation not found." }, { status: 404 });
  let sql = "";
  let values: unknown[] = [conversationId,user.id];
  if (action === "archive") sql = "UPDATE conversation_members SET archived_at=now() WHERE conversation_id=$1 AND user_id=$2";
  if (action === "unarchive") sql = "UPDATE conversation_members SET archived_at=NULL WHERE conversation_id=$1 AND user_id=$2";
  if (action === "pin") sql = "UPDATE conversation_members SET pinned_at=now() WHERE conversation_id=$1 AND user_id=$2";
  if (action === "unpin") sql = "UPDATE conversation_members SET pinned_at=NULL WHERE conversation_id=$1 AND user_id=$2";
  if (action === "unmute") sql = "UPDATE conversation_members SET muted_until=NULL WHERE conversation_id=$1 AND user_id=$2";
  if (action === "mute") {
    const minutes = Number(body.minutes ?? 60);
    if (![60, 480, 1440, 10080].includes(minutes)) return NextResponse.json({ ok: false, message: "Choose a supported mute duration." }, { status: 400 });
    sql = "UPDATE conversation_members SET muted_until=now()+($3::int * interval '1 minute') WHERE conversation_id=$1 AND user_id=$2";
    values = [conversationId,user.id,minutes];
  }
  const result = await db.query(sql + " RETURNING archived_at,pinned_at,muted_until", values);
  return NextResponse.json({ ok: true, settings: result.rows[0] });
}

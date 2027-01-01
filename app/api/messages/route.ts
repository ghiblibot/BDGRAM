import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { getRequestUser } from "@/lib/server/request-user";
import { AuthError, rateLimit, withTransaction } from "@/lib/server/auth";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ ok: false, message: "Sign in required." }, { status: 401 });
  const url = new URL(request.url);
  const conversationId = url.searchParams.get("conversationId") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(conversationId)) return NextResponse.json({ ok: false, message: "Invalid conversation." }, { status: 400 });
  const membership = await db.query("SELECT 1 FROM conversation_members WHERE conversation_id=$1 AND user_id=$2", [conversationId, user.id]);
  if (!membership.rowCount) return NextResponse.json({ ok: false, message: "Conversation not found." }, { status: 404 });
  const beforeId = url.searchParams.get("before");
  let before: {id:string;created_at:string}|null = null;
  if (beforeId) {
    if (!/^[0-9a-f-]{36}$/i.test(beforeId)) return NextResponse.json({ ok: false, message: "Invalid message cursor." }, { status: 400 });
    const cursor = await db.query("SELECT id,created_at FROM messages WHERE id=$1 AND conversation_id=$2 AND deleted_at IS NULL", [beforeId,conversationId]);
    if (!cursor.rowCount) return NextResponse.json({ ok: false, message: "Message cursor not found." }, { status: 404 });
    before = cursor.rows[0];
  }
  const result = await db.query(
    `SELECT m.id, m.sender_id, m.kind, m.body, m.reply_to_id, m.forwarded_from_id, m.edited_at, m.created_at,
            COALESCE(cot.display_name,u.display_name) AS sender_name, m.sender_cot_id,\n            (SELECT mm.media_id FROM message_media mm JOIN media_objects mo ON mo.id=mm.media_id WHERE mm.message_id=m.id AND mo.moderation_state='approved' LIMIT 1) AS media_id,\n            (SELECT mo.mime_type FROM message_media mm JOIN media_objects mo ON mo.id=mm.media_id WHERE mm.message_id=m.id AND mo.moderation_state='approved' LIMIT 1) AS mime_type
     FROM messages m LEFT JOIN users u ON u.id=m.sender_id LEFT JOIN cot_accounts cot ON cot.id=m.sender_cot_id
     WHERE m.conversation_id=$1 AND m.deleted_at IS NULL
       AND ($2::timestamptz IS NULL OR (m.created_at,m.id)<($2::timestamptz,$3::uuid))
     ORDER BY m.created_at DESC,m.id DESC LIMIT 101`,
    [conversationId,before?.created_at??null,before?.id??null],
  );
  const hasMore = result.rows.length > 100;
  const page = result.rows.slice(0,100);
  const nextBeforeId = page.length ? page[page.length-1].id as string : null;
  if (!before && page.length) {
    await db.query(
      "UPDATE conversation_members SET last_read_message_id=$1 WHERE conversation_id=$2 AND user_id=$3",
      [page[0].id, conversationId, user.id],
    );
  }
  return NextResponse.json({ ok: true, messages: page.reverse(), hasMore, nextBeforeId });
}

export async function POST(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ ok: false, message: "Sign in required." }, { status: 401 });
  try {
    await rateLimit(`messages:${user.id}`, 40, 60);
    const body = await request.json();
    const conversationId = String(body.conversationId ?? "");
    const message = String(body.body ?? "").trim();
    const replyToId = body.replyToId ? String(body.replyToId) : null;
    const forwardMessageId = body.forwardMessageId ? String(body.forwardMessageId) : null;
    if (forwardMessageId) {
      if (!/^[0-9a-f-]{36}$/i.test(conversationId) || !/^[0-9a-f-]{36}$/i.test(forwardMessageId)) return NextResponse.json({ ok: false, message: "Invalid message or conversation." }, { status: 400 });
      const destination = await db.query("SELECT cm.role,c.kind FROM conversation_members cm JOIN conversations c ON c.id=cm.conversation_id WHERE cm.conversation_id=$1 AND cm.user_id=$2", [conversationId,user.id]);
      if (!destination.rowCount) return NextResponse.json({ ok: false, message: "Destination conversation not found." }, { status: 404 });
      if (destination.rows[0].kind === "channel" && !["owner","admin","moderator"].includes(destination.rows[0].role)) return NextResponse.json({ ok: false, message: "Only channel administrators can post here." }, { status: 403 });
      const source = await db.query(
        `SELECT m.id,m.body,m.kind,m.sender_id,u.display_name AS sender_name
         FROM messages m LEFT JOIN users u ON u.id=m.sender_id
         JOIN conversation_members cm ON cm.conversation_id=m.conversation_id AND cm.user_id=$2
         WHERE m.id=$1 AND m.deleted_at IS NULL AND m.kind='text' LIMIT 1`,
        [forwardMessageId,user.id],
      );
      if (!source.rowCount) return NextResponse.json({ ok: false, message: "Only accessible text messages can be forwarded." }, { status: 404 });
      if (destination.rows[0].kind === "direct") {
        const blocked = await db.query(
          `SELECT 1 FROM conversation_members peer JOIN user_blocks b
           ON (b.blocker_id=$2 AND b.blocked_id=peer.user_id) OR (b.blocker_id=peer.user_id AND b.blocked_id=$2)
           WHERE peer.conversation_id=$1 AND peer.user_id<>$2 LIMIT 1`,
          [conversationId,user.id],
        );
        if (blocked.rowCount) return NextResponse.json({ ok: false, message: "Messaging is unavailable because this conversation is blocked." }, { status: 403 });
      }
      const forwarded = await withTransaction(async client => {
        const result = await client.query(
          `INSERT INTO messages(conversation_id,sender_id,kind,body,forwarded_from_id)
           VALUES($1,$2,'text',$3,$4) RETURNING id,sender_id,kind,body,forwarded_from_id,created_at`,
          [conversationId,user.id,source.rows[0].body,forwardMessageId],
        );
        await client.query("UPDATE conversations SET updated_at=now() WHERE id=$1",[conversationId]);
        await client.query("SELECT pg_notify('bdgram_events', json_build_object('conversationId',$1,'event','message')::text)",[conversationId]);
        return result.rows[0];
      });
      return NextResponse.json({ok:true,message:forwarded},{status:201});
    }
    if (!/^[0-9a-f-]{36}$/i.test(conversationId) || !message || message.length > 10000) {
      return NextResponse.json({ ok: false, message: "Enter a message up to 10,000 characters." }, { status: 400 });
    }
    const membership = await db.query(
      `SELECT cm.role, c.kind FROM conversation_members cm
       JOIN conversations c ON c.id=cm.conversation_id
       WHERE cm.conversation_id=$1 AND cm.user_id=$2`,
      [conversationId, user.id],
    );
    if (!membership.rowCount) return NextResponse.json({ ok: false, message: "Conversation not found." }, { status: 404 });
    if (membership.rows[0].kind === "channel" && !["owner", "admin", "moderator"].includes(membership.rows[0].role)) {
      return NextResponse.json({ ok: false, message: "Only channel administrators can post here." }, { status: 403 });
    }
    if (membership.rows[0].kind === "direct") {
      const blocked = await db.query(
        `SELECT 1 FROM conversation_members peer
         JOIN user_blocks b ON (b.blocker_id=$2 AND b.blocked_id=peer.user_id) OR (b.blocker_id=peer.user_id AND b.blocked_id=$2)
         WHERE peer.conversation_id=$1 AND peer.user_id<>$2 LIMIT 1`,
        [conversationId,user.id],
      );
      if (blocked.rowCount) return NextResponse.json({ ok: false, message: "Messaging is unavailable because this conversation is blocked." }, { status: 403 });
    }
    if (replyToId) {
      const reply = await db.query("SELECT 1 FROM messages WHERE id=$1 AND conversation_id=$2 AND deleted_at IS NULL", [replyToId, conversationId]);
      if (!reply.rowCount) return NextResponse.json({ ok: false, message: "Reply target not found." }, { status: 400 });
    }
    const created = await withTransaction(async client => {
      const result = await client.query(
        `INSERT INTO messages(conversation_id,sender_id,kind,body,reply_to_id)
         VALUES($1,$2,'text',$3,$4)
         RETURNING id, sender_id, kind, body, reply_to_id, created_at`,
        [conversationId, user.id, message, replyToId],
      );
      await client.query("UPDATE conversations SET updated_at=now() WHERE id=$1", [conversationId]);
      await client.query("SELECT pg_notify('bdgram_events', json_build_object('conversationId',$1,'event','message')::text)", [conversationId]);
      return result.rows[0];
    });
    return NextResponse.json({ ok: true, message: created }, { status: 201 });
  } catch (error) {
    const status = error instanceof AuthError ? error.status : 500;
    return NextResponse.json({ ok: false, message: error instanceof AuthError ? error.message : "Could not send the message." }, { status });
  }
}

export async function PATCH(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ ok: false, message: "Sign in required." }, { status: 401 });
  try {
    await rateLimit(`message-edits:${user.id}`, 60, 60);
    const body = await request.json();
    const messageId = String(body.messageId ?? "");
    const nextBody = String(body.body ?? "").trim();
    if (!/^[0-9a-f-]{36}$/i.test(messageId) || !nextBody || nextBody.length > 10000) {
      return NextResponse.json({ ok: false, message: "Enter a message up to 10,000 characters." }, { status: 400 });
    }
    const result = await db.query(
      `UPDATE messages
       SET body=$1, edited_at=now()
       WHERE id=$2 AND sender_id=$3 AND deleted_at IS NULL AND kind='text'
       RETURNING id, sender_id, kind, body, edited_at, created_at`,
      [nextBody, messageId, user.id],
    );
    if (!result.rowCount) return NextResponse.json({ ok: false, message: "Message not found or cannot be edited." }, { status: 404 });
    return NextResponse.json({ ok: true, message: result.rows[0] });
  } catch (error) {
    const status = error instanceof AuthError ? error.status : 500;
    return NextResponse.json({ ok: false, message: error instanceof AuthError ? error.message : "Could not edit the message." }, { status });
  }
}

export async function DELETE(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ ok: false, message: "Sign in required." }, { status: 401 });
  try {
    await rateLimit(`message-deletes:${user.id}`, 60, 60);
    const body = await request.json();
    const messageId = String(body.messageId ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(messageId)) {
      return NextResponse.json({ ok: false, message: "Invalid message." }, { status: 400 });
    }
    const result = await db.query(
      `UPDATE messages SET deleted_at=now()
       WHERE id=$1 AND sender_id=$2 AND deleted_at IS NULL
       RETURNING id`,
      [messageId, user.id],
    );
    if (!result.rowCount) return NextResponse.json({ ok: false, message: "Message not found or cannot be deleted." }, { status: 404 });
    await db.query("DELETE FROM message_reactions WHERE message_id=$1", [messageId]);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const status = error instanceof AuthError ? error.status : 500;
    return NextResponse.json({ ok: false, message: error instanceof AuthError ? error.message : "Could not delete the message." }, { status });
  }
}

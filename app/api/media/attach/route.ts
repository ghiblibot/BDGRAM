import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { getRequestUser } from "@/lib/server/request-user";
import { AuthError, rateLimit, withTransaction } from "@/lib/server/auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ ok: false, message: "Sign in required." }, { status: 401 });
  try {
    await rateLimit(`media-attach:${user.id}`, 30, 60);
    const body = await request.json();
    const conversationId = String(body.conversationId ?? "");
    const mediaId = String(body.mediaId ?? "");
    const fileName = String(body.fileName ?? "Attachment").replace(/[\\/\\u0000-\\u001f]/g, "").slice(0, 160) || "Attachment";
    if (!/^[0-9a-f-]{36}$/i.test(conversationId) || !/^[0-9a-f-]{36}$/i.test(mediaId)) {
      return NextResponse.json({ ok: false, message: "Invalid conversation or media file." }, { status: 400 });
    }
    const membership = await db.query(
      `SELECT cm.role,c.kind FROM conversation_members cm
       JOIN conversations c ON c.id=cm.conversation_id
       WHERE cm.conversation_id=$1 AND cm.user_id=$2`,
      [conversationId,user.id],
    );
    if (!membership.rowCount) return NextResponse.json({ ok: false, message: "Conversation not found." }, { status: 404 });
    if (membership.rows[0].kind === "channel" && !["owner","admin","moderator"].includes(membership.rows[0].role)) {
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
    const media = await db.query(
      "SELECT id,mime_type FROM media_objects WHERE id=$1 AND owner_id=$2 AND moderation_state='approved'",
      [mediaId,user.id],
    );
    if (!media.rowCount) return NextResponse.json({ ok: false, message: "Upload must be completed and verified before sending." }, { status: 400 });
    const mime = String(media.rows[0].mime_type);
    const kind = mime.startsWith("image/") ? "photo" : mime.startsWith("video/") ? "video" : mime.startsWith("audio/") ? "audio" : "document";
    const message = await withTransaction(async client => {
      const inserted = await client.query(
        `INSERT INTO messages(conversation_id,sender_id,kind,body)
         VALUES($1,$2,$3,$4)
         RETURNING id,sender_id,kind,body,created_at`,
        [conversationId,user.id,kind,fileName],
      );
      await client.query("INSERT INTO message_media(message_id,media_id) VALUES($1,$2)", [inserted.rows[0].id,mediaId]);
      await client.query("UPDATE conversations SET updated_at=now() WHERE id=$1", [conversationId]);
      await client.query("SELECT pg_notify('bdgram_events', json_build_object('conversationId',$1,'event','message')::text)", [conversationId]);
      return inserted.rows[0];
    });
    return NextResponse.json({ ok: true, message: { ...message, media_id: mediaId, mime_type: mime } }, { status: 201 });
  } catch (error) {
    const status = error instanceof AuthError ? error.status : 500;
    return NextResponse.json({ ok: false, message: error instanceof AuthError ? error.message : "Could not attach the media to this conversation." }, { status });
  }
}

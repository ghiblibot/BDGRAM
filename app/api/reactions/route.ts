import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { getRequestUser } from "@/lib/server/request-user";
import { AuthError, rateLimit, withTransaction } from "@/lib/server/auth";

export const runtime = "nodejs";

async function authorizedMessage(request: Request, messageId: string, userId: string) {
  const result = await db.query(
    `SELECT m.id, m.conversation_id
     FROM messages m
     JOIN conversation_members cm ON cm.conversation_id=m.conversation_id AND cm.user_id=$2
     WHERE m.id=$1 AND m.deleted_at IS NULL
     LIMIT 1`,
    [messageId, userId],
  );
  return result.rows[0] ?? null;
}

export async function GET(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ ok: false, message: "Sign in required." }, { status: 401 });
  const conversationId = new URL(request.url).searchParams.get("conversationId") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(conversationId)) {
    return NextResponse.json({ ok: false, message: "Invalid conversation." }, { status: 400 });
  }
  const membership = await db.query(
    "SELECT 1 FROM conversation_members WHERE conversation_id=$1 AND user_id=$2",
    [conversationId, user.id],
  );
  if (!membership.rowCount) return NextResponse.json({ ok: false, message: "Conversation not found." }, { status: 404 });
  const result = await db.query(
    `SELECT r.message_id, r.reaction_key, COUNT(*)::int AS count,
            BOOL_OR(r.user_id=$2) AS reacted_by_me
     FROM message_reactions r
     JOIN messages m ON m.id=r.message_id
     WHERE m.conversation_id=$1 AND m.deleted_at IS NULL
     GROUP BY r.message_id, r.reaction_key
     ORDER BY r.reaction_key`,
    [conversationId, user.id],
  );
  return NextResponse.json({ ok: true, reactions: result.rows });
}

export async function POST(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ ok: false, message: "Sign in required." }, { status: 401 });
  try {
    await rateLimit(`reactions:${user.id}`, 90, 60);
    const body = await request.json();
    const messageId = String(body.messageId ?? "");
    const reaction = String(body.reaction ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(messageId) || !["👍", "❤️", "😂", "😮", "😢", "🔥", "🎉"].includes(reaction)) {
      return NextResponse.json({ ok: false, message: "Choose a supported reaction." }, { status: 400 });
    }
    const message = await authorizedMessage(request, messageId, user.id);
    if (!message) return NextResponse.json({ ok: false, message: "Message not found." }, { status: 404 });
    await withTransaction(async client => {
      await client.query(
        "SELECT pg_advisory_xact_lock(hashtextextended($1, 0))",
        [`${messageId}:${user.id}:${reaction}`],
      );
      const existing = await client.query(
        "SELECT 1 FROM message_reactions WHERE message_id=$1 AND user_id=$2 AND reaction_key=$3",
        [messageId, user.id, reaction],
      );
      if (existing.rowCount) {
        await client.query(
          "DELETE FROM message_reactions WHERE message_id=$1 AND user_id=$2 AND reaction_key=$3",
          [messageId, user.id, reaction],
        );
      } else {
        await client.query(
          "INSERT INTO message_reactions(message_id,user_id,reaction_key) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
          [messageId, user.id, reaction],
        );
      }
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const status = error instanceof AuthError ? error.status : 500;
    return NextResponse.json({ ok: false, message: error instanceof AuthError ? error.message : "Could not update reaction." }, { status });
  }
}

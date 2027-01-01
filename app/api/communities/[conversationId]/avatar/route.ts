import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { getRequestUser } from "@/lib/server/request-user";

export const runtime = "nodejs";

export async function PATCH(request: Request, context: { params: Promise<{ conversationId: string }> }) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ ok: false, message: "Sign in required." }, { status: 401 });
  const { conversationId } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(conversationId)) return NextResponse.json({ ok: false, message: "Invalid community." }, { status: 400 });
  const body = await request.json().catch(() => ({}));
  const mediaId = body.avatarMediaId === null ? null : String(body.avatarMediaId ?? "");
  if (mediaId !== null && !/^[0-9a-f-]{36}$/i.test(mediaId)) return NextResponse.json({ ok: false, message: "Invalid community photo." }, { status: 400 });
  const member = await db.query(
    "SELECT cm.role,c.kind FROM conversation_members cm JOIN conversations c ON c.id=cm.conversation_id WHERE cm.conversation_id=$1 AND cm.user_id=$2",
    [conversationId,user.id],
  );
  if (!member.rowCount || !["owner","admin"].includes(member.rows[0].role) || member.rows[0].kind === "direct" || member.rows[0].kind === "saved") {
    return NextResponse.json({ ok: false, message: "Only community owners and admins can change this photo." }, { status: 403 });
  }
  if (mediaId !== null) {
    const photo = await db.query("SELECT 1 FROM media_objects WHERE id=$1 AND owner_id=$2 AND moderation_state='approved' AND mime_type LIKE 'image/%'", [mediaId,user.id]);
    if (!photo.rowCount) return NextResponse.json({ ok: false, message: "Upload a verified image you own first." }, { status: 400 });
  }
  const result = await db.query(
    "UPDATE conversations SET avatar_media_id=$1,updated_at=now() WHERE id=$2 RETURNING avatar_media_id",
    [mediaId,conversationId],
  );
  return NextResponse.json({ ok: true, avatarMediaId: result.rows[0].avatar_media_id });
}

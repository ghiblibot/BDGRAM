import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { getRequestUser } from "@/lib/server/request-user";
import { withTransaction } from "@/lib/server/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const uuid = /^[0-9a-f-]{36}$/i;

export async function GET(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ ok: false, message: "Sign in required." }, { status: 401 });

  const result = await db.query(
    `SELECT c.id, c.conversation_id, c.call_type, c.status, c.started_at, c.ended_at,
            c.initiated_by, conv.kind AS conversation_kind,
            CASE WHEN conv.kind='direct' THEN peer.display_name ELSE conv.title END AS conversation_title,
            COALESCE(json_agg(json_build_object(
              'userId', p.user_id, 'displayName', u.display_name,
              'joinedAt', p.joined_at, 'leftAt', p.left_at
            )) FILTER (WHERE p.user_id IS NOT NULL), '[]'::json) AS participants
     FROM calls c
     JOIN conversations conv ON conv.id=c.conversation_id
     JOIN call_participants mine ON mine.call_id=c.id AND mine.user_id=$1
     LEFT JOIN call_participants p ON p.call_id=c.id
     LEFT JOIN users u ON u.id=p.user_id
     LEFT JOIN LATERAL (
       SELECT u2.display_name FROM conversation_members cm
       JOIN users u2 ON u2.id=cm.user_id
       WHERE cm.conversation_id=conv.id AND cm.user_id<>$1
       ORDER BY cm.joined_at LIMIT 1
     ) peer ON conv.kind='direct'
     GROUP BY c.id, conv.id, peer.display_name
     ORDER BY c.started_at DESC
     LIMIT 100`,
    [user.id],
  );
  return NextResponse.json({ ok: true, calls: result.rows });
}

export async function POST(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ ok: false, message: "Sign in required." }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const conversationId = String(body.conversationId ?? "");
  const callType = String(body.callType ?? "audio");
  if (!uuid.test(conversationId) || !["audio", "video"].includes(callType)) {
    return NextResponse.json({ ok: false, message: "Choose a valid conversation and call type." }, { status: 400 });
  }

  try {
    const call = await withTransaction(async client => {
      const conversation = await client.query(
        `SELECT c.id,c.kind FROM conversations c
         JOIN conversation_members cm ON cm.conversation_id=c.id AND cm.user_id=$2
         WHERE c.id=$1 FOR UPDATE OF c`,
        [conversationId, user.id],
      );
      if (!conversation.rowCount) throw new Error("CONVERSATION_NOT_FOUND");
      const kind = String(conversation.rows[0].kind);
      if (!["direct", "group"].includes(kind)) throw new Error("CALLS_NOT_SUPPORTED");

      const members = await client.query(
        `SELECT cm.user_id FROM conversation_members cm
         JOIN users u ON u.id=cm.user_id
         WHERE cm.conversation_id=$1 AND u.disabled_at IS NULL
         ORDER BY cm.joined_at
         LIMIT 51`,
        [conversationId],
      );
      if (members.rows.length < 2) throw new Error("NO_RECIPIENT");
      if (members.rows.length > 50) throw new Error("GROUP_TOO_LARGE");

      const active = await client.query(
        `SELECT id FROM calls
         WHERE conversation_id=$1 AND status IN ('ringing','active')
         ORDER BY started_at DESC LIMIT 1 FOR UPDATE`,
        [conversationId],
      );
      if (active.rowCount) throw new Error("CALL_ALREADY_ACTIVE");

      const id = randomUUID();
      await client.query(
        "INSERT INTO calls(id,conversation_id,initiated_by,call_type,status) VALUES($1,$2,$3,$4,'ringing')",
        [id, conversationId, user.id, kind === "group" ? "group" : callType],
      );
      for (const member of members.rows) {
        await client.query(
          "INSERT INTO call_participants(call_id,user_id,joined_at) VALUES($1,$2,CASE WHEN $2=$3 THEN now() ELSE NULL END)",
          [id, member.user_id, user.id],
        );
      }
      return { id, conversationId, callType: kind === "group" ? "group" : callType, status: "ringing", startedAt: new Date().toISOString(), participantCount: members.rows.length };
    });
    return NextResponse.json({ ok: true, call }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const known: Record<string, [number, string]> = {
      CONVERSATION_NOT_FOUND: [404, "Conversation not found."],
      CALLS_NOT_SUPPORTED: [400, "Calls are available in direct chats and groups, not channels."],
      NO_RECIPIENT: [400, "At least one other member is required to call."],
      GROUP_TOO_LARGE: [400, "This group is too large for the current call limit."],
      CALL_ALREADY_ACTIVE: [409, "A call is already active in this conversation."],
    };
    const [status, text] = known[message] ?? [500, "Could not start the call."];
    return NextResponse.json({ ok: false, message: text }, { status });
  }
}

export async function PATCH(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ ok: false, message: "Sign in required." }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const callId = String(body.callId ?? "");
  const action = String(body.action ?? "");
  if (!uuid.test(callId) || !["accept", "reject", "end"].includes(action)) {
    return NextResponse.json({ ok: false, message: "Invalid call action." }, { status: 400 });
  }

  try {
    const result = await withTransaction(async client => {
      const participant = await client.query(
        `SELECT p.user_id,p.joined_at,p.left_at,c.status,c.initiated_by
         FROM call_participants p JOIN calls c ON c.id=p.call_id
         WHERE p.call_id=$1 AND p.user_id=$2 FOR UPDATE OF p,c`,
        [callId, user.id],
      );
      if (!participant.rowCount) throw new Error("CALL_NOT_FOUND");
      const row = participant.rows[0];
      if (row.status === "ended" || row.status === "missed" || row.status === "rejected") {
        throw new Error("CALL_FINISHED");
      }

      if (action === "accept") {
        if (row.status !== "ringing" || row.initiated_by === user.id) throw new Error("CANNOT_ACCEPT");
        await client.query("UPDATE call_participants SET joined_at=COALESCE(joined_at,now()),left_at=NULL WHERE call_id=$1 AND user_id=$2", [callId,user.id]);
        await client.query("UPDATE calls SET status='active' WHERE id=$1 AND status='ringing'", [callId]);
      } else if (action === "reject") {
        if (row.initiated_by === user.id) throw new Error("CANNOT_REJECT_OWN");
        await client.query("UPDATE call_participants SET left_at=now() WHERE call_id=$1 AND user_id=$2", [callId,user.id]);
        const remaining = await client.query("SELECT 1 FROM call_participants WHERE call_id=$1 AND user_id<>$2 AND left_at IS NULL LIMIT 1", [callId,user.id]);
        if (!remaining.rowCount) await client.query("UPDATE calls SET status='rejected',ended_at=now() WHERE id=$1", [callId]);
      } else {
        await client.query("UPDATE call_participants SET left_at=COALESCE(left_at,now()) WHERE call_id=$1 AND user_id=$2", [callId,user.id]);
        const remaining = await client.query("SELECT 1 FROM call_participants WHERE call_id=$1 AND left_at IS NULL LIMIT 1", [callId]);
        if (!remaining.rowCount) await client.query("UPDATE calls SET status='ended',ended_at=now() WHERE id=$1", [callId]);
      }
      const updated = await client.query("SELECT id,status,started_at,ended_at FROM calls WHERE id=$1", [callId]);
      return updated.rows[0];
    });
    return NextResponse.json({ ok: true, call: result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const known: Record<string, [number, string]> = {
      CALL_NOT_FOUND: [404, "Call not found."],
      CALL_FINISHED: [409, "This call has already finished."],
      CANNOT_ACCEPT: [409, "This call cannot be accepted by this participant."],
      CANNOT_REJECT_OWN: [400, "The caller should end the call instead."],
    };
    const [status, text] = known[message] ?? [500, "Could not update the call."];
    return NextResponse.json({ ok: false, message: text }, { status });
  }
}

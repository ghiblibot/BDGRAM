import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { getRequestUser } from "@/lib/server/request-user";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ ok: false, message: "Sign in required." }, { status: 401 });
  const conversationId = new URL(request.url).searchParams.get("conversationId") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(conversationId)) return NextResponse.json({ ok: false, message: "Invalid conversation." }, { status: 400 });
  const membership = await db.query(
    "SELECT 1 FROM conversation_members WHERE conversation_id=$1 AND user_id=$2",
    [conversationId,user.id],
  );
  if (!membership.rowCount) return NextResponse.json({ ok: false, message: "Conversation not found." }, { status: 404 });
  const client = await db.connect();
  await client.query("LISTEN bdgram_events");
  const encoder = new TextEncoder();
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  let closed = false;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (payload: string) => {
        if (closed) return;
        try { controller.enqueue(encoder.encode(`data: ${payload}\n\n`)); } catch { cleanup(); }
      };
      const onNotification = (message: { channel?: string; payload?: string }) => {
        if (message.channel !== "bdgram_events" || !message.payload) return;
        try {
          const event = JSON.parse(message.payload) as { conversationId?: string; event?: string };
          if (event.conversationId === conversationId) send(JSON.stringify({ event: event.event ?? "update" }));
        } catch { /* Ignore malformed notifications. */ }
      };
      const cleanup = () => {
        if (closed) return;
        closed = true;
        if (heartbeat) clearInterval(heartbeat);
        client.off("notification", onNotification);
        client.query("UNLISTEN bdgram_events").catch(() => undefined).finally(() => client.release());
        try { controller.close(); } catch { /* Already closed. */ }
      };
      client.on("notification", onNotification);
      send(JSON.stringify({ event: "ready" }));
      heartbeat = setInterval(() => send(JSON.stringify({ event: "ping" })), 25000);
      request.signal.addEventListener("abort", cleanup, { once: true });
    },
    cancel() {
      if (closed) return;
      closed = true;
      if (heartbeat) clearInterval(heartbeat);
      client.query("UNLISTEN bdgram_events").catch(() => undefined).finally(() => client.release());
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

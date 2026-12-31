import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { getRequestUser } from "@/lib/server/request-user";
import { AuthError, rateLimit, withTransaction } from "@/lib/server/auth";
export const runtime="nodejs";

async function membership(conversationId:string,userId:string) {
  const r=await db.query("SELECT cm.role,c.kind FROM conversation_members cm JOIN conversations c ON c.id=cm.conversation_id WHERE cm.conversation_id=$1 AND cm.user_id=$2",[conversationId,userId]);
  return r.rows[0] as {role:string;kind:string}|undefined;
}
function canPin(m:{role:string;kind:string}) {
  return m.kind==="direct"||["owner","admin","moderator"].includes(m.role);
}

export async function GET(request:Request) {
  const user=await getRequestUser(request);
  if(!user) return NextResponse.json({ok:false,message:"Sign in required."},{status:401});
  const conversationId=new URL(request.url).searchParams.get("conversationId")??"";
  if(!/^[0-9a-f-]{36}$/i.test(conversationId)) return NextResponse.json({ok:false,message:"Invalid conversation."},{status:400});
  const mine=await membership(conversationId,user.id);
  if(!mine) return NextResponse.json({ok:false,message:"Conversation not found."},{status:404});
  const result=await db.query(
    `SELECT pm.message_id,pm.pinned_by,pm.pinned_at,m.body,m.kind,
      COALESCE(cot.display_name,u.display_name) AS sender_name
     FROM pinned_messages pm JOIN messages m ON m.id=pm.message_id
     LEFT JOIN users u ON u.id=m.sender_id LEFT JOIN cot_accounts cot ON cot.id=m.sender_cot_id
     WHERE pm.conversation_id=$1 AND m.deleted_at IS NULL ORDER BY pm.pinned_at DESC LIMIT 50`,
    [conversationId],
  );
  return NextResponse.json({ok:true,pins:result.rows});
}

export async function POST(request:Request) {
  const user=await getRequestUser(request);
  if(!user) return NextResponse.json({ok:false,message:"Sign in required."},{status:401});
  try {
    await rateLimit(`message-pin:${user.id}`,50,3600);
    const body=await request.json();
    const conversationId=String(body.conversationId??"");
    const messageId=String(body.messageId??"");
    if(!/^[0-9a-f-]{36}$/i.test(conversationId)||!/^[0-9a-f-]{36}$/i.test(messageId)) return NextResponse.json({ok:false,message:"Invalid conversation or message."},{status:400});
    const mine=await membership(conversationId,user.id);
    if(!mine) return NextResponse.json({ok:false,message:"Conversation not found."},{status:404});
    if(!canPin(mine)) return NextResponse.json({ok:false,message:"Only community moderators can pin messages."},{status:403});
    const message=await db.query("SELECT 1 FROM messages WHERE id=$1 AND conversation_id=$2 AND deleted_at IS NULL",[messageId,conversationId]);
    if(!message.rowCount) return NextResponse.json({ok:false,message:"Message not found."},{status:404});
    await withTransaction(async client=>{
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",["pins:"+conversationId]);
      const count=await client.query("SELECT COUNT(*)::int AS n FROM pinned_messages WHERE conversation_id=$1",[conversationId]);
      const already=await client.query("SELECT 1 FROM pinned_messages WHERE conversation_id=$1 AND message_id=$2",[conversationId,messageId]);
      if(!already.rowCount&&Number(count.rows[0].n)>=50) throw new AuthError(409,"This conversation has reached its 50 pinned-message limit.");
      await client.query("INSERT INTO pinned_messages(conversation_id,message_id,pinned_by) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",[conversationId,messageId,user.id]);
    });
    return NextResponse.json({ok:true});
  } catch(error) {
    const status=error instanceof AuthError?error.status:500;
    return NextResponse.json({ok:false,message:error instanceof AuthError?error.message:"Could not pin message."},{status});
  }
}

export async function DELETE(request:Request) {
  const user=await getRequestUser(request);
  if(!user) return NextResponse.json({ok:false,message:"Sign in required."},{status:401});
  try {
    await rateLimit(`message-unpin:${user.id}`,50,3600);
    const body=await request.json();
    const conversationId=String(body.conversationId??"");
    const messageId=String(body.messageId??"");
    if(!/^[0-9a-f-]{36}$/i.test(conversationId)||!/^[0-9a-f-]{36}$/i.test(messageId)) return NextResponse.json({ok:false,message:"Invalid conversation or message."},{status:400});
    const mine=await membership(conversationId,user.id);
    if(!mine) return NextResponse.json({ok:false,message:"Conversation not found."},{status:404});
    if(!canPin(mine)) return NextResponse.json({ok:false,message:"Only community moderators can unpin messages."},{status:403});
    await db.query("DELETE FROM pinned_messages WHERE conversation_id=$1 AND message_id=$2",[conversationId,messageId]);
    return NextResponse.json({ok:true});
  } catch(error) {
    const status=error instanceof AuthError?error.status:500;
    return NextResponse.json({ok:false,message:error instanceof AuthError?error.message:"Could not unpin message."},{status});
  }
}

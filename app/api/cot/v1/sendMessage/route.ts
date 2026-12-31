import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { getCotFromRequest } from "@/lib/server/cot-auth";
import { AuthError, rateLimit, withTransaction } from "@/lib/server/auth";
export const runtime="nodejs";
export async function POST(request:Request) {
  const cot=await getCotFromRequest(request);
  if(!cot) return NextResponse.json({ok:false,error:"Unauthorized"},{status:401});
  try {
    await rateLimit(`cot-send:${cot.id}`,60,60);
    const body=await request.json();
    const conversationId=String(body.conversationId??"");
    const text=String(body.text??"").trim();
    if(!/^[0-9a-f-]{36}$/i.test(conversationId)||!text||text.length>10000) return NextResponse.json({ok:false,error:"A valid conversationId and text up to 10,000 characters are required."},{status:400});
    const member=await db.query(
      "SELECT cm.role,c.kind FROM conversation_members cm JOIN conversations c ON c.id=cm.conversation_id WHERE cm.conversation_id=$1 AND cm.user_id=$2",
      [conversationId,cot.owner_id],
    );
    if(!member.rowCount) return NextResponse.json({ok:false,error:"The Cot owner must be a member of the destination conversation."},{status:403});
    if(member.rows[0].kind==="channel"&&!["owner","admin","moderator"].includes(member.rows[0].role)) return NextResponse.json({ok:false,error:"The Cot owner cannot post in this channel."},{status:403});
    if(member.rows[0].kind==="direct") {
      const blocked=await db.query(
        `SELECT 1 FROM conversation_members peer JOIN user_blocks b
         ON (b.blocker_id=$2 AND b.blocked_id=peer.user_id) OR (b.blocker_id=peer.user_id AND b.blocked_id=$2)
         WHERE peer.conversation_id=$1 AND peer.user_id<>$2 LIMIT 1`,
        [conversationId,cot.owner_id],
      );
      if(blocked.rowCount) return NextResponse.json({ok:false,error:"Messaging is unavailable because this conversation is blocked."},{status:403});
    }
    const message=await withTransaction(async client=>{
      const r=await client.query(
        `INSERT INTO messages(conversation_id,sender_id,sender_cot_id,kind,body)
         VALUES($1,$2,$3,'text',$4) RETURNING id,conversation_id,kind,body,created_at`,
        [conversationId,cot.owner_id,cot.id,text],
      );
      await client.query("UPDATE conversations SET updated_at=now() WHERE id=$1",[conversationId]);
      return r.rows[0];
    });
    return NextResponse.json({ok:true,result:message},{status:201});
  } catch(error) {
    const status=error instanceof AuthError?error.status:500;
    return NextResponse.json({ok:false,error:error instanceof AuthError?error.message:"Could not send message."},{status});
  }
}

import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { getRequestUser } from "@/lib/server/request-user";
import { AuthError, rateLimit, withTransaction } from "@/lib/server/auth";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const user=await getRequestUser(request);
  if(!user) return NextResponse.json({ok:false,message:"Sign in required."},{status:401});
  const conversationId=new URL(request.url).searchParams.get("conversationId")??"";
  if(!/^[0-9a-f-]{36}$/i.test(conversationId)) return NextResponse.json({ok:false,message:"Invalid conversation."},{status:400});
  const member=await db.query("SELECT 1 FROM conversation_members WHERE conversation_id=$1 AND user_id=$2",[conversationId,user.id]);
  if(!member.rowCount) return NextResponse.json({ok:false,message:"Conversation not found."},{status:404});
  const result=await db.query(
    `SELECT p.id,p.message_id,p.question,p.is_anonymous,p.allows_multiple,p.closes_at,
      COALESCE(jsonb_agg(jsonb_build_object('id',o.id,'text',o.option_text,'votes',COALESCE(v.vote_count,0),'voted_by_me',COALESCE(v.mine,FALSE)) ORDER BY o.sort_order) FILTER(WHERE o.id IS NOT NULL),'[]'::jsonb) AS options
     FROM polls p JOIN messages m ON m.id=p.message_id
     LEFT JOIN poll_options o ON o.poll_id=p.id
     LEFT JOIN LATERAL (
       SELECT COUNT(*)::int AS vote_count,BOOL_OR(pv.user_id=$2) AS mine
       FROM poll_votes pv WHERE pv.poll_id=p.id AND pv.option_id=o.id
     ) v ON o.id IS NOT NULL
     WHERE m.conversation_id=$1 AND m.deleted_at IS NULL
     GROUP BY p.id ORDER BY p.created_at DESC LIMIT 100`,
    [conversationId,user.id],
  );
  return NextResponse.json({ok:true,polls:result.rows});
}

export async function POST(request: Request) {
  const user=await getRequestUser(request);
  if(!user) return NextResponse.json({ok:false,message:"Sign in required."},{status:401});
  try {
    const body=await request.json();
    const action=String(body.action??"");
    if(action==="create") {
      await rateLimit(`poll-create:${user.id}`,10,3600);
      const conversationId=String(body.conversationId??"");
      const question=String(body.question??"").trim();
      const options=Array.isArray(body.options)?body.options.map((v:unknown)=>String(v).trim()):[];
      const allowsMultiple=body.allowsMultiple===true;
      if(!/^[0-9a-f-]{36}$/i.test(conversationId)||question.length<2||question.length>300||options.length<2||options.length>10||options.some((v:string)=>!v||v.length>100)||new Set(options.map((v:string)=>v.toLowerCase())).size!==options.length) {
        return NextResponse.json({ok:false,message:"A poll needs a question and 2–10 unique options."},{status:400});
      }
      const membership=await db.query(
        "SELECT cm.role,c.kind FROM conversation_members cm JOIN conversations c ON c.id=cm.conversation_id WHERE cm.conversation_id=$1 AND cm.user_id=$2",
        [conversationId,user.id],
      );
      if(!membership.rowCount) return NextResponse.json({ok:false,message:"Conversation not found."},{status:404});
      if(membership.rows[0].kind==="channel"&&!["owner","admin","moderator"].includes(membership.rows[0].role)) return NextResponse.json({ok:false,message:"Only channel administrators can post polls."},{status:403});
      const created=await withTransaction(async client=>{
        const msg=await client.query("INSERT INTO messages(conversation_id,sender_id,kind,body) VALUES($1,$2,'poll',$3) RETURNING id,created_at",[conversationId,user.id,question]);
        const poll=await client.query("INSERT INTO polls(message_id,question,is_anonymous,allows_multiple) VALUES($1,$2,$3,$4) RETURNING id",[msg.rows[0].id,question,body.isAnonymous!==false,allowsMultiple]);
        for(let i=0;i<options.length;i++) await client.query("INSERT INTO poll_options(poll_id,option_text,sort_order) VALUES($1,$2,$3)",[poll.rows[0].id,options[i],i]);
        await client.query("UPDATE conversations SET updated_at=now() WHERE id=$1",[conversationId]);
        return {messageId:msg.rows[0].id,pollId:poll.rows[0].id,createdAt:msg.rows[0].created_at};
      });
      return NextResponse.json({ok:true,...created},{status:201});
    }
    if(action==="vote") {
      await rateLimit(`poll-vote:${user.id}`,60,60);
      const pollId=String(body.pollId??"");
      const optionIds: string[]=Array.isArray(body.optionIds)?body.optionIds.map((v:unknown)=>String(v)).filter((id:string,index:number,all:string[])=>all.indexOf(id)===index):[];
      if(!/^[0-9a-f-]{36}$/i.test(pollId)||optionIds.length<1||optionIds.length>10||optionIds.some((id:string)=>!/^[0-9a-f-]{36}$/i.test(id))) return NextResponse.json({ok:false,message:"Choose one or more valid poll options."},{status:400});
      const poll=await db.query(
        `SELECT p.id,p.allows_multiple,p.closes_at,m.conversation_id
         FROM polls p JOIN messages m ON m.id=p.message_id
         JOIN conversation_members cm ON cm.conversation_id=m.conversation_id AND cm.user_id=$2
         WHERE p.id=$1 AND m.deleted_at IS NULL LIMIT 1`,
        [pollId,user.id],
      );
      if(!poll.rowCount) return NextResponse.json({ok:false,message:"Poll not found."},{status:404});
      const data=poll.rows[0];
      if(data.closes_at&&new Date(data.closes_at).getTime()<=Date.now()) return NextResponse.json({ok:false,message:"This poll is closed."},{status:409});
      if(!data.allows_multiple&&optionIds.length!==1) return NextResponse.json({ok:false,message:"This poll allows one answer only."},{status:400});
      const valid=await db.query("SELECT id FROM poll_options WHERE poll_id=$1 AND id=ANY($2::uuid[])",[pollId,optionIds]);
      if(valid.rowCount!==optionIds.length) return NextResponse.json({ok:false,message:"One or more options do not belong to this poll."},{status:400});
      await withTransaction(async client=>{
        await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",[pollId+":"+user.id]);
        await client.query("DELETE FROM poll_votes WHERE poll_id=$1 AND user_id=$2",[pollId,user.id]);
        for(const optionId of optionIds) await client.query("INSERT INTO poll_votes(poll_id,option_id,user_id) VALUES($1,$2,$3)",[pollId,optionId,user.id]);
      });
      return NextResponse.json({ok:true});
    }
    return NextResponse.json({ok:false,message:"Unknown poll action."},{status:400});
  } catch(error) {
    const status=error instanceof AuthError?error.status:500;
    return NextResponse.json({ok:false,message:error instanceof AuthError?error.message:"Could not update poll."},{status});
  }
}

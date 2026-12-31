import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { db } from "@/lib/server/db";
import { getRequestUser } from "@/lib/server/request-user";
import { AuthError, rateLimit, sha256 } from "@/lib/server/auth";
export const runtime="nodejs";

async function membership(conversationId:string,userId:string) {
  const r=await db.query("SELECT cm.role,c.kind FROM conversation_members cm JOIN conversations c ON c.id=cm.conversation_id WHERE cm.conversation_id=$1 AND cm.user_id=$2",[conversationId,userId]);
  return r.rows[0] as {role:string;kind:string}|undefined;
}

export async function GET(request:Request) {
  const user=await getRequestUser(request);
  if(!user) return NextResponse.json({ok:false,message:"Sign in required."},{status:401});
  const conversationId=new URL(request.url).searchParams.get("conversationId")??"";
  if(!/^[0-9a-f-]{36}$/i.test(conversationId)) return NextResponse.json({ok:false,message:"Invalid community."},{status:400});
  const mine=await membership(conversationId,user.id);
  if(!mine||!["owner","admin"].includes(mine.role)||mine.kind==="direct"||mine.kind==="saved") return NextResponse.json({ok:false,message:"Only community owners and admins can view invites."},{status:403});
  const result=await db.query("SELECT id,expires_at,max_uses,use_count,created_at,revoked_at FROM conversation_invites WHERE conversation_id=$1 ORDER BY created_at DESC LIMIT 50",[conversationId]);
  return NextResponse.json({ok:true,invites:result.rows});
}

export async function POST(request:Request) {
  const user=await getRequestUser(request);
  if(!user) return NextResponse.json({ok:false,message:"Sign in required."},{status:401});
  try {
    await rateLimit(`invite-create:${user.id}`,30,3600);
    const body=await request.json();
    const conversationId=String(body.conversationId??"");
    const expiresInHours=body.expiresInHours===null?null:Number(body.expiresInHours??168);
    const maxUses=body.maxUses===null?null:Number(body.maxUses??100);
    if(!/^[0-9a-f-]{36}$/i.test(conversationId)||!(expiresInHours===null||[1,24,168,720].includes(expiresInHours))||!(maxUses===null||(Number.isInteger(maxUses)&&maxUses>=1&&maxUses<=1000))) return NextResponse.json({ok:false,message:"Invalid invite expiry or use limit."},{status:400});
    const mine=await membership(conversationId,user.id);
    if(!mine||!["owner","admin"].includes(mine.role)||mine.kind==="direct"||mine.kind==="saved") return NextResponse.json({ok:false,message:"Only community owners and admins can create invites."},{status:403});
    const token=randomBytes(32).toString("base64url");
    const result=await db.query(
      `INSERT INTO conversation_invites(conversation_id,token_hash,created_by,expires_at,max_uses)
       VALUES($1,$2,$3,CASE WHEN $4::int IS NULL THEN NULL ELSE now()+($4::int*interval '1 hour') END,$5)
       RETURNING id,expires_at,max_uses,use_count,created_at`,
      [conversationId,sha256(token),user.id,expiresInHours,maxUses],
    );
    return NextResponse.json({ok:true,invite:result.rows[0],token},{status:201});
  } catch(error) {
    const status=error instanceof AuthError?error.status:500;
    return NextResponse.json({ok:false,message:error instanceof AuthError?error.message:"Could not create invite."},{status});
  }
}

export async function DELETE(request:Request) {
  const user=await getRequestUser(request);
  if(!user) return NextResponse.json({ok:false,message:"Sign in required."},{status:401});
  try {
    await rateLimit(`invite-revoke:${user.id}`,60,3600);
    const body=await request.json();
    const inviteId=String(body.inviteId??"");
    if(!/^[0-9a-f-]{36}$/i.test(inviteId)) return NextResponse.json({ok:false,message:"Invalid invite."},{status:400});
    const result=await db.query(
      `UPDATE conversation_invites i SET revoked_at=COALESCE(i.revoked_at,now())
       FROM conversation_members cm
       WHERE i.id=$1 AND cm.conversation_id=i.conversation_id AND cm.user_id=$2 AND cm.role IN ('owner','admin')
       RETURNING i.id,i.revoked_at`,
      [inviteId,user.id],
    );
    if(!result.rowCount) return NextResponse.json({ok:false,message:"Invite not found or permission denied."},{status:404});
    return NextResponse.json({ok:true,invite:result.rows[0]});
  } catch(error) {
    const status=error instanceof AuthError?error.status:500;
    return NextResponse.json({ok:false,message:error instanceof AuthError?error.message:"Could not revoke invite."},{status});
  }
}

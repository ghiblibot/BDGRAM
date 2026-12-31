import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { getRequestUser } from "@/lib/server/request-user";
import { AuthError, rateLimit, withTransaction } from "@/lib/server/auth";

export const runtime = "nodejs";
type RouteContext = { params: Promise<{ conversationId: string }> };
const validId = (v: string) => /^[0-9a-f-]{36}$/i.test(v);

async function getMembership(conversationId: string, userId: string) {
  const r = await db.query(
    "SELECT cm.role,c.kind FROM conversation_members cm JOIN conversations c ON c.id=cm.conversation_id WHERE cm.conversation_id=$1 AND cm.user_id=$2",
    [conversationId,userId],
  );
  return r.rows[0] as {role:string;kind:string}|undefined;
}

export async function GET(request: Request, {params}: RouteContext) {
  const user=await getRequestUser(request);
  if(!user) return NextResponse.json({ok:false,message:"Sign in required."},{status:401});
  const {conversationId}=await params;
  if(!validId(conversationId)) return NextResponse.json({ok:false,message:"Invalid community."},{status:400});
  const mine=await getMembership(conversationId,user.id);
  if(!mine || mine.kind==="direct" || mine.kind==="saved") return NextResponse.json({ok:false,message:"Community not found."},{status:404});
  const result=await db.query(
    `SELECT u.id,u.display_name,u.username,cm.role,cm.joined_at
     FROM conversation_members cm JOIN users u ON u.id=cm.user_id
     WHERE cm.conversation_id=$1 ORDER BY
       CASE cm.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 WHEN 'moderator' THEN 2 ELSE 3 END,
       cm.joined_at ASC LIMIT 500`,
    [conversationId],
  );
  return NextResponse.json({ok:true,kind:mine.kind,myRole:mine.role,members:result.rows});
}

export async function POST(request: Request, {params}: RouteContext) {
  const user=await getRequestUser(request);
  if(!user) return NextResponse.json({ok:false,message:"Sign in required."},{status:401});
  const {conversationId}=await params;
  if(!validId(conversationId)) return NextResponse.json({ok:false,message:"Invalid community."},{status:400});
  try {
    await rateLimit(`community-members-add:${user.id}`,30,3600);
    const mine=await getMembership(conversationId,user.id);
    if(!mine || !["owner","admin"].includes(mine.role) || mine.kind==="direct") return NextResponse.json({ok:false,message:"Only community owners and admins can add members."},{status:403});
    const body=await request.json();
    const username=String(body.username??"").trim().replace(/^@/,"");
    if(!/^[A-Za-z0-9_]{5,32}$/.test(username)) return NextResponse.json({ok:false,message:"Enter a valid username."},{status:400});
    const found=await db.query("SELECT id,display_name,username FROM users WHERE lower(username)=lower($1) AND id<>$2 AND disabled_at IS NULL AND email_verified_at IS NOT NULL LIMIT 1",[username,user.id]);
    if(!found.rowCount) return NextResponse.json({ok:false,message:"Verified user not found."},{status:404});
    const peer=found.rows[0];
    const blocked=await db.query("SELECT 1 FROM user_blocks WHERE (blocker_id=$1 AND blocked_id=$2) OR (blocker_id=$2 AND blocked_id=$1) LIMIT 1",[user.id,peer.id]);
    if(blocked.rowCount) return NextResponse.json({ok:false,message:"This member cannot be added."},{status:403});
    await db.query("INSERT INTO conversation_members(conversation_id,user_id,role) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",[conversationId,peer.id,mine.kind==="channel"?"subscriber":"member"]);
    await db.query("UPDATE conversations SET updated_at=now() WHERE id=$1",[conversationId]);
    return NextResponse.json({ok:true,member:peer},{status:201});
  } catch(error) {
    const status=error instanceof AuthError?error.status:500;
    return NextResponse.json({ok:false,message:error instanceof AuthError?error.message:"Could not add member."},{status});
  }
}

export async function PATCH(request: Request, {params}: RouteContext) {
  const user=await getRequestUser(request);
  if(!user) return NextResponse.json({ok:false,message:"Sign in required."},{status:401});
  const {conversationId}=await params;
  if(!validId(conversationId)) return NextResponse.json({ok:false,message:"Invalid community."},{status:400});
  try {
    await rateLimit(`community-members-role:${user.id}`,30,3600);
    const mine=await getMembership(conversationId,user.id);
    if(!mine || mine.role!=="owner" || mine.kind==="direct") return NextResponse.json({ok:false,message:"Only the owner can change member roles."},{status:403});
    const body=await request.json();
    const targetId=String(body.userId??"");
    const role=String(body.role??"");
    if(!validId(targetId) || !["admin","moderator","member","subscriber"].includes(role)) return NextResponse.json({ok:false,message:"Invalid member or role."},{status:400});
    if(targetId===user.id) return NextResponse.json({ok:false,message:"The owner role cannot be changed here."},{status:400});
    const result=await db.query(
      "UPDATE conversation_members SET role=$1 WHERE conversation_id=$2 AND user_id=$3 AND role<>'owner' RETURNING user_id,role",
      [role,conversationId,targetId],
    );
    if(!result.rowCount) return NextResponse.json({ok:false,message:"Member not found."},{status:404});
    return NextResponse.json({ok:true,member:result.rows[0]});
  } catch(error) {
    const status=error instanceof AuthError?error.status:500;
    return NextResponse.json({ok:false,message:error instanceof AuthError?error.message:"Could not update member role."},{status});
  }
}

export async function DELETE(request: Request, {params}: RouteContext) {
  const user=await getRequestUser(request);
  if(!user) return NextResponse.json({ok:false,message:"Sign in required."},{status:401});
  const {conversationId}=await params;
  if(!validId(conversationId)) return NextResponse.json({ok:false,message:"Invalid community."},{status:400});
  try {
    await rateLimit(`community-members-remove:${user.id}`,30,3600);
    const mine=await getMembership(conversationId,user.id);
    if(!mine || mine.kind==="direct") return NextResponse.json({ok:false,message:"Community not found."},{status:404});
    const body=await request.json().catch(()=>({}));
    const targetId=String(body.userId??user.id);
    if(!validId(targetId)) return NextResponse.json({ok:false,message:"Invalid member."},{status:400});
    if(targetId===user.id) {
      if(mine.role==="owner") return NextResponse.json({ok:false,message:"Transfer ownership before leaving this community."},{status:409});
    } else {
      if(!["owner","admin"].includes(mine.role)) return NextResponse.json({ok:false,message:"Only owners and admins can remove other members."},{status:403});
      const target=await getMembership(conversationId,targetId);
      if(!target || target.role==="owner" || (mine.role==="admin" && target.role!=="member" && target.role!=="subscriber")) return NextResponse.json({ok:false,message:"You cannot remove this member."},{status:403});
    }
    await withTransaction(async client=>{
      await client.query("DELETE FROM conversation_members WHERE conversation_id=$1 AND user_id=$2",[conversationId,targetId]);
      await client.query("UPDATE conversations SET updated_at=now() WHERE id=$1",[conversationId]);
    });
    return NextResponse.json({ok:true,left:targetId===user.id});
  } catch(error) {
    const status=error instanceof AuthError?error.status:500;
    return NextResponse.json({ok:false,message:error instanceof AuthError?error.message:"Could not remove community member."},{status});
  }
}

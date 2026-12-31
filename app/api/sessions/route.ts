import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { getRequestUser } from "@/lib/server/request-user";
import { AuthError, rateLimit } from "@/lib/server/auth";

export const runtime="nodejs";

export async function GET(request:Request) {
  const user=await getRequestUser(request);
  if(!user) return NextResponse.json({ok:false,message:"Sign in required."},{status:401});
  const result=await db.query(
    `SELECT id,device_label,user_agent,created_at,last_seen_at,expires_at,revoked_at
     FROM user_sessions WHERE user_id=$1 AND revoked_at IS NULL AND expires_at>now() ORDER BY last_seen_at DESC LIMIT 100`,
    [user.id],
  );
  return NextResponse.json({ok:true,currentSessionId:user.session_id,sessions:result.rows});
}

export async function DELETE(request:Request) {
  const user=await getRequestUser(request);
  if(!user) return NextResponse.json({ok:false,message:"Sign in required."},{status:401});
  try {
    await rateLimit(`sessions-revoke:${user.id}`,30,3600);
    const body=await request.json();
    const sessionId=String(body.sessionId??"");
    if(!/^[0-9a-f-]{36}$/i.test(sessionId)) return NextResponse.json({ok:false,message:"Invalid session."},{status:400});
    if(sessionId===user.session_id) return NextResponse.json({ok:false,message:"Use Sign out to end the current session."},{status:400});
    const result=await db.query("UPDATE user_sessions SET revoked_at=COALESCE(revoked_at,now()) WHERE id=$1 AND user_id=$2 RETURNING id",[sessionId,user.id]);
    if(!result.rowCount) return NextResponse.json({ok:false,message:"Session not found."},{status:404});
    return NextResponse.json({ok:true});
  } catch(error) {
    const status=error instanceof AuthError?error.status:500;
    return NextResponse.json({ok:false,message:error instanceof AuthError?error.message:"Could not revoke session."},{status});
  }
}

export async function POST(request:Request) {
  const user=await getRequestUser(request);
  if(!user) return NextResponse.json({ok:false,message:"Sign in required."},{status:401});
  try {
    await rateLimit(`sessions-revoke-all:${user.id}`,10,3600);
    await db.query("UPDATE user_sessions SET revoked_at=now() WHERE user_id=$1 AND id<>$2 AND revoked_at IS NULL",[user.id,user.session_id]);
    return NextResponse.json({ok:true});
  } catch(error) {
    const status=error instanceof AuthError?error.status:500;
    return NextResponse.json({ok:false,message:error instanceof AuthError?error.message:"Could not revoke other sessions."},{status});
  }
}

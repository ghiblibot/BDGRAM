import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { getRequestUser } from "@/lib/server/request-user";
export const runtime = "nodejs";
export async function GET(request: Request) {
 const user=await getRequestUser(request);
 if(!user) return NextResponse.json({ok:false,message:"Sign in required."},{status:401});
 const r=await db.query("SELECT id,email,display_name,username,created_at FROM users WHERE id=$1",[user.id]);
 return NextResponse.json({ok:true,user:r.rows[0]});
}
export async function PATCH(request: Request) {
 const user=await getRequestUser(request);
 if(!user) return NextResponse.json({ok:false,message:"Sign in required."},{status:401});
 try {
  const body=await request.json(); const username=String(body.username??"").trim().replace(/^@/,"");
  if(!/^[A-Za-z0-9_]{5,32}$/.test(username)) return NextResponse.json({ok:false,message:"Username must be 5–32 letters, numbers or underscores."},{status:400});
  const r=await db.query("UPDATE users SET username=$1,updated_at=now() WHERE id=$2 RETURNING id,email,display_name,username,created_at",[username,user.id]);
  return NextResponse.json({ok:true,user:r.rows[0]});
 } catch(e) {
  const code=(e as {code?:string})?.code;
  return NextResponse.json({ok:false,message:code==="23505"?"That username is already taken.":"Could not update username."},{status:code==="23505"?409:500});
 }
}

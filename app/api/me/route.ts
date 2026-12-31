import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { getRequestUser } from "@/lib/server/request-user";
import { AuthError, rateLimit } from "@/lib/server/auth";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const user=await getRequestUser(request);
  if(!user) return NextResponse.json({ok:false,message:"Sign in required."},{status:401});
  const r=await db.query("SELECT id,email,display_name,username,bio,created_at FROM users WHERE id=$1",[user.id]);
  return NextResponse.json({ok:true,user:r.rows[0]});
}

export async function PATCH(request: Request) {
  const user=await getRequestUser(request);
  if(!user) return NextResponse.json({ok:false,message:"Sign in required."},{status:401});
  try {
    await rateLimit(`profile-update:${user.id}`,30,3600);
    const body=await request.json();
    const username=String(body.username??"").trim().replace(/^@/,"");
    const displayName=String(body.displayName??"").trim();
    const bio=String(body.bio??"").trim();
    if(!/^[A-Za-z0-9_]{5,32}$/.test(username)) return NextResponse.json({ok:false,message:"Username must be 5–32 letters, numbers or underscores."},{status:400});
    if(displayName.length<2||displayName.length>60) return NextResponse.json({ok:false,message:"Display name must be 2–60 characters."},{status:400});
    if(bio.length>160) return NextResponse.json({ok:false,message:"Bio must be 160 characters or less."},{status:400});
    const r=await db.query(
      "UPDATE users SET username=$1,display_name=$2,bio=$3,updated_at=now() WHERE id=$4 RETURNING id,email,display_name,username,bio,created_at",
      [username,displayName,bio,user.id],
    );
    return NextResponse.json({ok:true,user:r.rows[0]});
  } catch(e) {
    const code=(e as {code?:string})?.code;
    const status=e instanceof AuthError?e.status:code==="23505"?409:500;
    return NextResponse.json({ok:false,message:e instanceof AuthError?e.message:code==="23505"?"That username is already taken.":"Could not update profile."},{status});
  }
}

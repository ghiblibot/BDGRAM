import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { getRequestUser } from "@/lib/server/request-user";
import { AuthError, rateLimit } from "@/lib/server/auth";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const user=await getRequestUser(request);
  if(!user) return NextResponse.json({ok:false,message:"Sign in required."},{status:401});
  const r=await db.query("SELECT id,email,display_name,username,bio,avatar_media_id,created_at FROM users WHERE id=$1",[user.id]);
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
    const avatarMediaId=body.avatarMediaId===null?null:String(body.avatarMediaId??"");
    if(!/^[A-Za-z0-9_]{5,32}$/.test(username)) return NextResponse.json({ok:false,message:"Username must be 5–32 letters, numbers or underscores."},{status:400});
    if(displayName.length<2||displayName.length>60) return NextResponse.json({ok:false,message:"Display name must be 2–60 characters."},{status:400});
    if(bio.length>160) return NextResponse.json({ok:false,message:"Bio must be 160 characters or less."},{status:400});
    if(avatarMediaId!==null){
      if(!/^[0-9a-f-]{36}$/i.test(avatarMediaId)) return NextResponse.json({ok:false,message:"Invalid profile photo."},{status:400});
      const photo=await db.query("SELECT 1 FROM media_objects WHERE id=$1 AND owner_id=$2 AND moderation_state='approved' AND mime_type LIKE 'image/%'",[avatarMediaId,user.id]);
      if(!photo.rowCount) return NextResponse.json({ok:false,message:"Upload a verified image you own first."},{status:400});
    }
    const r=await db.query(
      "UPDATE users SET username=$1,display_name=$2,bio=$3,avatar_media_id=CASE WHEN $4::boolean THEN $5::uuid ELSE avatar_media_id END,updated_at=now() WHERE id=$6 RETURNING id,email,display_name,username,bio,avatar_media_id,created_at",
      [username,displayName,bio,Object.prototype.hasOwnProperty.call(body,"avatarMediaId"),avatarMediaId,user.id],
    );
    return NextResponse.json({ok:true,user:r.rows[0]});
  } catch(e) {
    const code=(e as {code?:string})?.code;
    const status=e instanceof AuthError?e.status:code==="23505"?409:500;
    return NextResponse.json({ok:false,message:e instanceof AuthError?e.message:code==="23505"?"That username is already taken.":"Could not update profile."},{status});
  }
}

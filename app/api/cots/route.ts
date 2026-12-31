import { NextResponse } from "next/server";
import { randomBytes, randomUUID } from "node:crypto";
import { db } from "@/lib/server/db";
import { getRequestUser } from "@/lib/server/request-user";
import { AuthError, rateLimit, sha256 } from "@/lib/server/auth";

export const runtime = "nodejs";

function makeToken(id:string) {
  return `cot_${id}_${randomBytes(32).toString("base64url")}`;
}

export async function GET(request:Request) {
  const user=await getRequestUser(request);
  if(!user) return NextResponse.json({ok:false,message:"Sign in required."},{status:401});
  const result=await db.query(
    `SELECT id,display_name,username,description,webhook_url,token_rotated_at,created_at,revoked_at
     FROM cot_accounts WHERE owner_id=$1 ORDER BY created_at DESC LIMIT 100`,
    [user.id],
  );
  return NextResponse.json({ok:true,cots:result.rows});
}

export async function POST(request:Request) {
  const user=await getRequestUser(request);
  if(!user) return NextResponse.json({ok:false,message:"Sign in required."},{status:401});
  try {
    await rateLimit(`cots-create:${user.id}`,10,3600);
    const body=await request.json();
    const displayName=String(body.displayName??"").trim();
    const description=String(body.description??"").trim();
    let username=String(body.username??"").trim().replace(/^@/,"");
    if(/cot$/i.test(username)) username=username.slice(0,-3)+"Cot";
    if(displayName.length<2||displayName.length>50||! /^[A-Za-z0-9_]{3,28}Cot$/.test(username)||description.length>160) {
      return NextResponse.json({ok:false,message:"Enter a 2–50 character name, a username ending in Cot, and a description up to 160 characters."},{status:400});
    }
    const id=randomUUID();
    const token=makeToken(id);
    const result=await db.query(
      `INSERT INTO cot_accounts(id,owner_id,display_name,username,description,token_hash)
       VALUES($1,$2,$3,$4,$5,$6)
       RETURNING id,display_name,username,description,created_at,token_rotated_at`,
      [id,user.id,displayName,username,description,sha256(token)],
    );
    return NextResponse.json({ok:true,cot:result.rows[0],token,warning:"Copy this token now. It will not be shown again."},{status:201});
  } catch(error) {
    const code=(error as {code?:string})?.code;
    const status=error instanceof AuthError?error.status:code==="23505"?409:500;
    return NextResponse.json({ok:false,message:error instanceof AuthError?error.message:code==="23505"?"That Cot username is already taken.":"Could not create Cot."},{status});
  }
}

export async function PATCH(request:Request) {
  const user=await getRequestUser(request);
  if(!user) return NextResponse.json({ok:false,message:"Sign in required."},{status:401});
  try {
    await rateLimit(`cots-rotate:${user.id}`,20,3600);
    const body=await request.json();
    const id=String(body.id??"");
    if(!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ok:false,message:"Invalid Cot."},{status:400});
    const token=makeToken(id);
    const result=await db.query(
      `UPDATE cot_accounts SET token_hash=$1,token_rotated_at=now(),revoked_at=NULL
       WHERE id=$2 AND owner_id=$3
       RETURNING id,display_name,username,description,token_rotated_at`,
      [sha256(token),id,user.id],
    );
    if(!result.rowCount) return NextResponse.json({ok:false,message:"Cot not found."},{status:404});
    return NextResponse.json({ok:true,cot:result.rows[0],token,warning:"The previous token is now invalid. Copy this token now."});
  } catch(error) {
    const status=error instanceof AuthError?error.status:500;
    return NextResponse.json({ok:false,message:error instanceof AuthError?error.message:"Could not rotate Cot token."},{status});
  }
}

export async function DELETE(request:Request) {
  const user=await getRequestUser(request);
  if(!user) return NextResponse.json({ok:false,message:"Sign in required."},{status:401});
  try {
    await rateLimit(`cots-revoke:${user.id}`,20,3600);
    const body=await request.json();
    const id=String(body.id??"");
    if(!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ok:false,message:"Invalid Cot."},{status:400});
    const result=await db.query(
      "UPDATE cot_accounts SET revoked_at=COALESCE(revoked_at,now()) WHERE id=$1 AND owner_id=$2 RETURNING id,revoked_at",
      [id,user.id],
    );
    if(!result.rowCount) return NextResponse.json({ok:false,message:"Cot not found."},{status:404});
    return NextResponse.json({ok:true,cot:result.rows[0]});
  } catch(error) {
    const status=error instanceof AuthError?error.status:500;
    return NextResponse.json({ok:false,message:error instanceof AuthError?error.message:"Could not revoke Cot token."},{status});
  }
}

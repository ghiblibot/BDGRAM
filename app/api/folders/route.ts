import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { getRequestUser } from "@/lib/server/request-user";
import { AuthError, rateLimit } from "@/lib/server/auth";
export const runtime="nodejs";

export async function GET(request:Request) {
  const user=await getRequestUser(request);
  if(!user) return NextResponse.json({ok:false,message:"Sign in required."},{status:401});
  const result=await db.query(
    `SELECT f.id,f.name,f.position,COUNT(fi.conversation_id)::int AS conversation_count,
      COALESCE(jsonb_agg(fi.conversation_id) FILTER(WHERE fi.conversation_id IS NOT NULL),'[]'::jsonb) AS conversation_ids
     FROM conversation_folders f LEFT JOIN conversation_folder_items fi ON fi.folder_id=f.id AND fi.user_id=f.user_id
     WHERE f.user_id=$1 GROUP BY f.id ORDER BY f.position,f.created_at`,
    [user.id],
  );
  return NextResponse.json({ok:true,folders:result.rows});
}

export async function POST(request:Request) {
  const user=await getRequestUser(request);
  if(!user) return NextResponse.json({ok:false,message:"Sign in required."},{status:401});
  try {
    await rateLimit(`folders-create:${user.id}`,20,3600);
    const body=await request.json();
    const name=String(body.name??"").trim();
    if(name.length<1||name.length>40) return NextResponse.json({ok:false,message:"Folder name must be 1–40 characters."},{status:400});
    const result=await db.query("INSERT INTO conversation_folders(user_id,name,position) VALUES($1,$2,(SELECT COALESCE(MAX(position),-1)+1 FROM conversation_folders WHERE user_id=$1)) RETURNING id,name,position",[user.id,name]);
    return NextResponse.json({ok:true,folder:result.rows[0]},{status:201});
  } catch(error) {
    const code=(error as {code?:string})?.code;
    const status=error instanceof AuthError?error.status:code==="23505"?409:500;
    return NextResponse.json({ok:false,message:error instanceof AuthError?error.message:code==="23505"?"A folder with that name already exists.":"Could not create folder."},{status});
  }
}

export async function PATCH(request:Request) {
  const user=await getRequestUser(request);
  if(!user) return NextResponse.json({ok:false,message:"Sign in required."},{status:401});
  try {
    await rateLimit(`folders-update:${user.id}`,40,3600);
    const body=await request.json();
    const id=String(body.id??"");
    const name=String(body.name??"").trim();
    if(!/^[0-9a-f-]{36}$/i.test(id)||name.length<1||name.length>40) return NextResponse.json({ok:false,message:"Invalid folder or name."},{status:400});
    const result=await db.query("UPDATE conversation_folders SET name=$1 WHERE id=$2 AND user_id=$3 RETURNING id,name,position",[name,id,user.id]);
    if(!result.rowCount) return NextResponse.json({ok:false,message:"Folder not found."},{status:404});
    return NextResponse.json({ok:true,folder:result.rows[0]});
  } catch(error) {
    const code=(error as {code?:string})?.code;
    const status=error instanceof AuthError?error.status:code==="23505"?409:500;
    return NextResponse.json({ok:false,message:error instanceof AuthError?error.message:code==="23505"?"A folder with that name already exists.":"Could not update folder."},{status});
  }
}

export async function DELETE(request:Request) {
  const user=await getRequestUser(request);
  if(!user) return NextResponse.json({ok:false,message:"Sign in required."},{status:401});
  const body=await request.json().catch(()=>({}));
  const id=String(body.id??"");
  if(!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ok:false,message:"Invalid folder."},{status:400});
  const result=await db.query("DELETE FROM conversation_folders WHERE id=$1 AND user_id=$2 RETURNING id",[id,user.id]);
  if(!result.rowCount) return NextResponse.json({ok:false,message:"Folder not found."},{status:404});
  return NextResponse.json({ok:true});
}

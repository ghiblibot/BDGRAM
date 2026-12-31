import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { getRequestUser } from "@/lib/server/request-user";
import { AuthError, rateLimit } from "@/lib/server/auth";
export const runtime="nodejs";

export async function POST(request:Request) {
  const user=await getRequestUser(request);
  if(!user) return NextResponse.json({ok:false,message:"Sign in required."},{status:401});
  try {
    await rateLimit(`folder-items:${user.id}`,120,3600);
    const body=await request.json();
    const conversationId=String(body.conversationId??"");
    const folderId=body.folderId===null?null:String(body.folderId??"");
    if(!/^[0-9a-f-]{36}$/i.test(conversationId)||(folderId&&!/^[0-9a-f-]{36}$/i.test(folderId))) return NextResponse.json({ok:false,message:"Invalid conversation or folder."},{status:400});
    const member=await db.query("SELECT 1 FROM conversation_members WHERE conversation_id=$1 AND user_id=$2",[conversationId,user.id]);
    if(!member.rowCount) return NextResponse.json({ok:false,message:"Conversation not found."},{status:404});
    if(folderId) {
      const folder=await db.query("SELECT 1 FROM conversation_folders WHERE id=$1 AND user_id=$2",[folderId,user.id]);
      if(!folder.rowCount) return NextResponse.json({ok:false,message:"Folder not found."},{status:404});
    }
    await db.query("DELETE FROM conversation_folder_items fi USING conversation_folders f WHERE fi.folder_id=f.id AND f.user_id=$1 AND fi.conversation_id=$2",[user.id,conversationId]);
    if(folderId) await db.query("INSERT INTO conversation_folder_items(folder_id,conversation_id,user_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",[folderId,conversationId,user.id]);
    return NextResponse.json({ok:true});
  } catch(error) {
    const status=error instanceof AuthError?error.status:500;
    return NextResponse.json({ok:false,message:error instanceof AuthError?error.message:"Could not update folder assignment."},{status});
  }
}

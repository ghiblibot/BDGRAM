import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { getRequestUser } from "@/lib/server/request-user";
import { AuthError, rateLimit, sha256, withTransaction } from "@/lib/server/auth";
export const runtime="nodejs";

export async function POST(request:Request) {
  const user=await getRequestUser(request);
  if(!user) return NextResponse.json({ok:false,message:"Sign in required."},{status:401});
  try {
    await rateLimit(`invite-join:${user.id}`,30,3600);
    const body=await request.json();
    const token=String(body.token??"").trim();
    if(token.length<32||token.length>128) return NextResponse.json({ok:false,message:"Invalid invite token."},{status:400});
    const joined=await withTransaction(async client=>{
      const found=await client.query(
        `SELECT i.id,i.conversation_id,i.expires_at,i.max_uses,i.use_count,c.kind
         FROM conversation_invites i JOIN conversations c ON c.id=i.conversation_id
         WHERE i.token_hash=$1 AND i.revoked_at IS NULL FOR UPDATE OF i`,
        [sha256(token)],
      );
      if(!found.rowCount) throw new AuthError(404,"Invite not found or revoked.");
      const invite=found.rows[0];
      if(invite.expires_at&&new Date(invite.expires_at).getTime()<=Date.now()) throw new AuthError(410,"This invite has expired.");
      if(invite.max_uses!==null&&Number(invite.use_count)>=Number(invite.max_uses)) throw new AuthError(410,"This invite has reached its use limit.");
      if(["direct","saved"].includes(invite.kind)) throw new AuthError(400,"This invite cannot be used for that conversation.");
      const already=await client.query("SELECT 1 FROM conversation_members WHERE conversation_id=$1 AND user_id=$2",[invite.conversation_id,user.id]);
      if(!already.rowCount) {
        await client.query("INSERT INTO conversation_members(conversation_id,user_id,role) VALUES($1,$2,$3)",[invite.conversation_id,user.id,invite.kind==="channel"?"subscriber":"member"]);
        await client.query("UPDATE conversation_invites SET use_count=use_count+1 WHERE id=$1",[invite.id]);
      }
      return {conversationId:invite.conversation_id,alreadyMember:!!already.rowCount,kind:invite.kind};
    });
    return NextResponse.json({ok:true,...joined});
  } catch(error) {
    const status=error instanceof AuthError?error.status:500;
    return NextResponse.json({ok:false,message:error instanceof AuthError?error.message:"Could not join community."},{status});
  }
}

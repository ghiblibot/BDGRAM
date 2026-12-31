import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { getRequestUser } from "@/lib/server/request-user";
import { AuthError, hashPassword, rateLimit, verifyPassword, withTransaction } from "@/lib/server/auth";

export const runtime="nodejs";

export async function POST(request:Request) {
  const user=await getRequestUser(request);
  if(!user) return NextResponse.json({ok:false,message:"Sign in required."},{status:401});
  try {
    await rateLimit(`password-change:${user.id}`,5,3600);
    const body=await request.json();
    const currentPassword=String(body.currentPassword??"");
    const newPassword=String(body.newPassword??"");
    const confirmPassword=String(body.confirmPassword??"");
    if(newPassword.length<12||newPassword.length>128) throw new AuthError(400,"New password must be 12–128 characters.");
    if(newPassword!==confirmPassword) throw new AuthError(400,"New passwords do not match.");
    if(currentPassword===newPassword) throw new AuthError(400,"Choose a different new password.");
    const row=await db.query("SELECT password_hash FROM users WHERE id=$1 AND disabled_at IS NULL",[user.id]);
    if(!row.rowCount||!(await verifyPassword(row.rows[0].password_hash,currentPassword))) throw new AuthError(400,"Current password is incorrect.");
    const passwordHash=await hashPassword(newPassword);
    await withTransaction(async client=>{
      await client.query("UPDATE users SET password_hash=$1,updated_at=now() WHERE id=$2",[passwordHash,user.id]);
      await client.query("UPDATE user_sessions SET revoked_at=now() WHERE user_id=$1 AND id<>$2 AND revoked_at IS NULL",[user.id,user.session_id]);
    });
    return NextResponse.json({ok:true,message:"Password changed. Other device sessions have been signed out."});
  } catch(error) {
    const status=error instanceof AuthError?error.status:500;
    return NextResponse.json({ok:false,message:error instanceof AuthError?error.message:"Could not change password."},{status});
  }
}

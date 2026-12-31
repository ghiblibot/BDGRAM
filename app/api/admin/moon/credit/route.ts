import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { getRequestUser } from "@/lib/server/request-user";
import { AuthError, rateLimit, withTransaction, normalizeEmail } from "@/lib/server/auth";

export const runtime="nodejs";

export async function POST(request:Request) {
  const user=await getRequestUser(request);
  if(!user) return NextResponse.json({ok:false,message:"Sign in required."},{status:401});
  const adminEmail=process.env.BDGRAM_ADMIN_EMAIL;
  if(!adminEmail) return NextResponse.json({ok:false,message:"BDGRAM_ADMIN_EMAIL is not configured."},{status:503});
  if(normalizeEmail(user.email)!==normalizeEmail(adminEmail)) return NextResponse.json({ok:false,message:"Admin access required."},{status:403});
  try {
    await rateLimit(`moon-admin-credit:${user.id}`,100,3600);
    const body=await request.json();
    const targetUserId=String(body.userId??"");
    const amount=Number(body.amount);
    const note=String(body.note??"").trim().slice(0,160);
    if(!/^[0-9a-f-]{36}$/i.test(targetUserId)||!Number.isSafeInteger(amount)||amount<1||amount>1000000||note.length<2) {
      return NextResponse.json({ok:false,message:"Enter a valid user, positive Moon amount and reason."},{status:400});
    }
    const target=await db.query("SELECT id FROM users WHERE id=$1 AND disabled_at IS NULL AND email_verified_at IS NOT NULL",[targetUserId]);
    if(!target.rowCount) return NextResponse.json({ok:false,message:"Verified user not found."},{status:404});
    const entry=await withTransaction(async client=>{
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",["moon:"+targetUserId]);
      const r=await client.query(
        `INSERT INTO moon_ledger(user_id,amount,entry_type,note,created_by_admin)
         VALUES($1,$2,'admin_credit',$3,$4)
         RETURNING id,user_id,amount,entry_type,note,created_at`,
        [targetUserId,amount,note,user.id],
      );
      return r.rows[0];
    });
    return NextResponse.json({ok:true,entry},{status:201});
  } catch(error) {
    const status=error instanceof AuthError?error.status:500;
    return NextResponse.json({ok:false,message:error instanceof AuthError?error.message:"Could not credit Moon."},{status});
  }
}

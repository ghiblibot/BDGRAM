import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { getRequestUser } from "@/lib/server/request-user";
import { AuthError, rateLimit, withTransaction } from "@/lib/server/auth";

export const runtime="nodejs";

export async function GET(request:Request) {
  const user=await getRequestUser(request);
  if(!user) return NextResponse.json({ok:false,message:"Sign in required."},{status:401});
  const result=await db.query(
    `SELECT COALESCE(SUM(amount),0)::bigint AS balance,
      COUNT(*)::int AS entry_count
     FROM moon_ledger WHERE user_id=$1`,
    [user.id],
  );
  const entries=await db.query(
    `SELECT id,amount,entry_type,note,created_at
     FROM moon_ledger WHERE user_id=$1 ORDER BY created_at DESC LIMIT 100`,
    [user.id],
  );
  return NextResponse.json({ok:true,balance:result.rows[0].balance,entryCount:result.rows[0].entry_count,entries:entries.rows});
}

export async function POST(request:Request) {
  const user=await getRequestUser(request);
  if(!user) return NextResponse.json({ok:false,message:"Sign in required."},{status:401});
  try {
    await rateLimit(`moon-spend:${user.id}`,30,3600);
    const body=await request.json();
    const amount=Number(body.amount);
    const note=String(body.note??"").trim().slice(0,160);
    const referenceId=body.referenceId?String(body.referenceId):null;
    if(!Number.isSafeInteger(amount)||amount<1||amount>1000000||note.length<2||(referenceId&&!/^[0-9a-f-]{36}$/i.test(referenceId))) {
      return NextResponse.json({ok:false,message:"Enter a valid Moon amount and short description."},{status:400});
    }
    const result=await withTransaction(async client=>{
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",["moon:"+user.id]);
      const balance=await client.query("SELECT COALESCE(SUM(amount),0)::bigint AS balance FROM moon_ledger WHERE user_id=$1",[user.id]);
      if(BigInt(balance.rows[0].balance)<BigInt(amount)) throw new AuthError(409,"Not enough BDGRAM Moon.");
      const entry=await client.query(
        `INSERT INTO moon_ledger(user_id,amount,entry_type,reference_id,note)
         VALUES($1,$2,'spend',$3,$4) RETURNING id,amount,entry_type,note,created_at`,
        [user.id,-amount,referenceId,note],
      );
      return {entry:entry.rows[0],balance:(BigInt(balance.rows[0].balance)-BigInt(amount)).toString()};
    });
    return NextResponse.json({ok:true,...result},{status:201});
  } catch(error) {
    const status=error instanceof AuthError?error.status:500;
    return NextResponse.json({ok:false,message:error instanceof AuthError?error.message:"Could not spend Moon."},{status});
  }
}

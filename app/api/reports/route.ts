import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { getRequestUser } from "@/lib/server/request-user";
import { AuthError, rateLimit } from "@/lib/server/auth";
export const runtime="nodejs";

const reasons=new Set(["spam","harassment","scam","impersonation","illegal_content","other"]);

export async function POST(request:Request) {
  const user=await getRequestUser(request);
  if(!user) return NextResponse.json({ok:false,message:"Sign in required."},{status:401});
  try {
    await rateLimit(`abuse-report:${user.id}`,10,3600);
    const body=await request.json();
    const messageId=body.messageId?String(body.messageId):null;
    let reportedUserId=body.reportedUserId?String(body.reportedUserId):null;
    const reason=String(body.reason??"");
    const details=String(body.details??"").trim();
    if(!reasons.has(reason)||details.length>2000) return NextResponse.json({ok:false,message:"Choose a valid reason and keep details under 2,000 characters."},{status:400});
    if(messageId&&!/^[0-9a-f-]{36}$/i.test(messageId)) return NextResponse.json({ok:false,message:"Invalid message."},{status:400});
    if(reportedUserId&&!/^[0-9a-f-]{36}$/i.test(reportedUserId)) return NextResponse.json({ok:false,message:"Invalid user."},{status:400});
    if(messageId) {
      const target=await db.query(
        `SELECT m.sender_id FROM messages m
         JOIN conversation_members mine ON mine.conversation_id=m.conversation_id AND mine.user_id=$2
         WHERE m.id=$1 AND m.deleted_at IS NULL`,
        [messageId,user.id],
      );
      if(!target.rowCount) return NextResponse.json({ok:false,message:"Message not found or not accessible."},{status:404});
      reportedUserId=target.rows[0].sender_id??reportedUserId;
    }
    if(!reportedUserId&&!messageId) return NextResponse.json({ok:false,message:"Select a user or message to report."},{status:400});
    if(reportedUserId===user.id) return NextResponse.json({ok:false,message:"You cannot report yourself."},{status:400});
    const result=await db.query(
      `INSERT INTO abuse_reports(reporter_id,reported_user_id,message_id,reason,details)
       VALUES($1,$2,$3,$4,$5) RETURNING id,status,created_at`,
      [user.id,reportedUserId,messageId,reason,details||null],
    );
    return NextResponse.json({ok:true,report:result.rows[0],message:"Report submitted. Thank you for helping keep BDGRAM safe."},{status:201});
  } catch(error) {
    const status=error instanceof AuthError?error.status:500;
    return NextResponse.json({ok:false,message:error instanceof AuthError?error.message:"Could not submit report."},{status});
  }
}

export async function GET(request:Request) {
  const user=await getRequestUser(request);
  if(!user) return NextResponse.json({ok:false,message:"Sign in required."},{status:401});
  const adminEmail=process.env.BDGRAM_ADMIN_EMAIL?.trim().toLowerCase();
  if(!adminEmail||user.email.toLowerCase()!==adminEmail) return NextResponse.json({ok:false,message:"Admin access required."},{status:403});
  const url=new URL(request.url);
  const status=url.searchParams.get("status")??"open";
  if(!["open","reviewing","resolved","dismissed","all"].includes(status)) return NextResponse.json({ok:false,message:"Invalid report status."},{status:400});
  const result=await db.query(
    `SELECT r.id,r.reason,r.details,r.status,r.created_at,
       reporter.display_name AS reporter_name,reporter.username AS reporter_username,
       target.display_name AS reported_name,target.username AS reported_username,
       r.message_id,m.body AS message_body
     FROM abuse_reports r
     JOIN users reporter ON reporter.id=r.reporter_id
     LEFT JOIN users target ON target.id=r.reported_user_id
     LEFT JOIN messages m ON m.id=r.message_id
     WHERE ($1='all' OR r.status=$1)
     ORDER BY r.created_at DESC LIMIT 100`,
    [status],
  );
  return NextResponse.json({ok:true,reports:result.rows});
}

export async function PATCH(request:Request) {
  const user=await getRequestUser(request);
  if(!user) return NextResponse.json({ok:false,message:"Sign in required."},{status:401});
  const adminEmail=process.env.BDGRAM_ADMIN_EMAIL?.trim().toLowerCase();
  if(!adminEmail||user.email.toLowerCase()!==adminEmail) return NextResponse.json({ok:false,message:"Admin access required."},{status:403});
  try {
    await rateLimit(`report-review:${user.id}`,120,3600);
    const body=await request.json();
    const reportId=String(body.reportId??"");
    const status=String(body.status??"");
    if(!/^[0-9a-f-]{36}$/i.test(reportId)||!["reviewing","resolved","dismissed","open"].includes(status)) return NextResponse.json({ok:false,message:"Invalid report or status."},{status:400});
    const result=await db.query("UPDATE abuse_reports SET status=$1 WHERE id=$2 RETURNING id,status",[status,reportId]);
    if(!result.rowCount) return NextResponse.json({ok:false,message:"Report not found."},{status:404});
    return NextResponse.json({ok:true,report:result.rows[0]});
  } catch(error) {
    const code=(error as {code?:string})?.code;
    const httpStatus=error instanceof AuthError?error.status:500;
    return NextResponse.json({ok:false,message:error instanceof AuthError?error.message:"Could not update report."},{status:httpStatus});
  }
}

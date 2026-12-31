import { NextResponse } from "next/server";
import { getCotFromRequest } from "@/lib/server/cot-auth";
export const runtime="nodejs";
export async function GET(request:Request) {
  const cot=await getCotFromRequest(request);
  if(!cot) return NextResponse.json({ok:false,error:"Unauthorized"},{status:401});
  return NextResponse.json({ok:true,result:{id:cot.id,is_bot:true,first_name:cot.display_name,username:cot.username,description:cot.description}});
}

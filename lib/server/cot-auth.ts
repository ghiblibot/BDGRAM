import "server-only";
import { db } from "@/lib/server/db";
import { sha256 } from "@/lib/server/auth";

export async function getCotFromRequest(request:Request) {
  const authorization=request.headers.get("authorization")??"";
  const token=authorization.startsWith("Bearer ")?authorization.slice(7).trim():"";
  if(token.length<40||token.length>256) return null;
  const result=await db.query(
    `SELECT id,owner_id,display_name,username,description
     FROM cot_accounts WHERE token_hash=$1 AND revoked_at IS NULL LIMIT 1`,
    [sha256(token)],
  );
  return result.rows[0]??null;
}

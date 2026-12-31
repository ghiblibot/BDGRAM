import "server-only";
import { getSessionUser } from "@/lib/server/auth";

export async function getRequestUser(request: Request) {
  const cookie = request.headers.get("cookie") ?? "";
  const raw = cookie.split(";").map(part => part.trim()).find(part => part.startsWith("bdgram_session="))?.slice("bdgram_session=".length);
  let token: string | undefined;
  try { token = raw ? decodeURIComponent(raw) : undefined; } catch { token = undefined; }
  return getSessionUser(token);
}

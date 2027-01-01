import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { getRequestUser } from "@/lib/server/request-user";
import { AuthError, rateLimit } from "@/lib/server/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ ok: false, message: "Sign in required." }, { status: 401 });
  const result = await db.query(
    `SELECT s.id,s.user_id,u.display_name,u.username,s.media_id,m.mime_type,s.caption,
            s.visibility,s.created_at,s.expires_at,
            EXISTS(SELECT 1 FROM story_views sv WHERE sv.story_id=s.id AND sv.viewer_id=$1) AS viewed,
            (SELECT COUNT(*)::int FROM story_views sv WHERE sv.story_id=s.id) AS view_count
     FROM stories s
     JOIN users u ON u.id=s.user_id
     JOIN media_objects m ON m.id=s.media_id AND m.moderation_state='approved'
     WHERE s.expires_at>now()
       AND (s.user_id=$1 OR s.visibility='everyone' OR
            (s.visibility='contacts' AND EXISTS(
              SELECT 1 FROM user_contacts uc WHERE uc.owner_id=$1 AND uc.contact_user_id=s.user_id
            )))
     ORDER BY s.created_at DESC
     LIMIT 200`,
    [user.id],
  );
  return NextResponse.json({ ok: true, stories: result.rows });
}

export async function POST(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ ok: false, message: "Sign in required." }, { status: 401 });
  try {
    await rateLimit(`stories-create:${user.id}`, 10, 3600);
    const body = await request.json();
    const mediaId = String(body.mediaId ?? "");
    const caption = String(body.caption ?? "").trim().slice(0, 500);
    const visibility = String(body.visibility ?? "contacts");
    if (!/^[0-9a-f-]{36}$/i.test(mediaId) || !["everyone","contacts","close_friends"].includes(visibility)) {
      return NextResponse.json({ ok: false, message: "Invalid story details." }, { status: 400 });
    }
    const media = await db.query(
      "SELECT id,mime_type FROM media_objects WHERE id=$1 AND owner_id=$2 AND moderation_state='approved'",
      [mediaId,user.id],
    );
    if (!media.rowCount || !(String(media.rows[0].mime_type).startsWith("image/") || String(media.rows[0].mime_type).startsWith("video/"))) {
      return NextResponse.json({ ok: false, message: "Stories support verified photos and videos only." }, { status: 400 });
    }
    const result = await db.query(
      `INSERT INTO stories(user_id,media_id,caption,visibility,expires_at)
       VALUES($1,$2,$3,$4,now()+interval '24 hours')
       RETURNING id,user_id,media_id,caption,visibility,created_at,expires_at`,
      [user.id,mediaId,caption,visibility],
    );
    return NextResponse.json({ ok: true, story: result.rows[0] }, { status: 201 });
  } catch (error) {
    const status = error instanceof AuthError ? error.status : 500;
    return NextResponse.json({ ok: false, message: error instanceof AuthError ? error.message : "Could not publish story." }, { status });
  }
}

export async function PATCH(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ ok: false, message: "Sign in required." }, { status: 401 });
  try {
    await rateLimit(`stories-view:${user.id}`, 120, 60);
    const body = await request.json();
    const storyId = String(body.storyId ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(storyId)) return NextResponse.json({ ok: false, message: "Invalid story." }, { status: 400 });
    const allowed = await db.query(
      `SELECT 1 FROM stories s
       WHERE s.id=$1 AND s.expires_at>now()
         AND (s.user_id=$2 OR s.visibility='everyone' OR
              (s.visibility='contacts' AND EXISTS(
                SELECT 1 FROM user_contacts uc WHERE uc.owner_id=$2 AND uc.contact_user_id=s.user_id
              )))`,
      [storyId,user.id],
    );
    if (!allowed.rowCount) return NextResponse.json({ ok: false, message: "Story not found." }, { status: 404 });
    await db.query(
      "INSERT INTO story_views(story_id,viewer_id) VALUES($1,$2) ON CONFLICT(story_id,viewer_id) DO NOTHING",
      [storyId,user.id],
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    const status = error instanceof AuthError ? error.status : 500;
    return NextResponse.json({ ok: false, message: error instanceof AuthError ? error.message : "Could not record story view." }, { status });
  }
}

export async function DELETE(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ ok: false, message: "Sign in required." }, { status: 401 });
  try {
    const body = await request.json();
    const storyId = String(body.storyId ?? "");
    const result = await db.query("DELETE FROM stories WHERE id=$1 AND user_id=$2 RETURNING id", [storyId,user.id]);
    if (!result.rowCount) return NextResponse.json({ ok: false, message: "Story not found." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, message: "Could not delete story." }, { status: 500 });
  }
}

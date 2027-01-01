import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/server/db";
import { getRequestUser } from "@/lib/server/request-user";
import { AuthError, rateLimit } from "@/lib/server/auth";
import { createDownloadUrl, createUploadUrl, inspectStoredObject, promoteStoredObject, readObjectPrefix, removeStoredObject } from "@/lib/server/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const allowedTypes = new Set([
  "image/jpeg", "image/png", "image/webp", "image/gif",
  "video/mp4", "video/webm",
  "audio/mpeg", "audio/mp4", "audio/ogg", "audio/webm",
  "application/pdf",
]);
const MAX_BYTES = 100 * 1024 * 1024;

function signatureMatches(type: string, bytes: Uint8Array) {
  const starts = (...values: number[]) => values.every((value, index) => bytes[index] === value);
  if (type === "image/jpeg") return starts(0xff, 0xd8, 0xff);
  if (type === "image/png") return starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
  if (type === "image/gif") return String.fromCharCode(...bytes.slice(0, 3)) === "GIF";
  if (type === "image/webp") return String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  if (type === "video/mp4" || type === "audio/mp4") return String.fromCharCode(...bytes.slice(4, 8)) === "ftyp";
  if (type === "video/webm" || type === "audio/webm") return starts(0x1a, 0x45, 0xdf, 0xa3);
  if (type === "audio/ogg") return String.fromCharCode(...bytes.slice(0, 4)) === "OggS";
  if (type === "audio/mpeg") return String.fromCharCode(...bytes.slice(0, 3)) === "ID3" || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0);
  if (type === "application/pdf") return String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-";
  return false;
}

export async function POST(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ ok: false, message: "Sign in required." }, { status: 401 });
  try {
    await rateLimit(`media-upload:${user.id}`, 20, 60);
    const body = await request.json();
    const contentType = String(body.contentType ?? "").toLowerCase();
    const byteSize = Number(body.byteSize);
    if (!allowedTypes.has(contentType) || !Number.isSafeInteger(byteSize) || byteSize < 1 || byteSize > MAX_BYTES) {
      return NextResponse.json({ ok: false, message: "Unsupported file type or file exceeds the 100 MB limit." }, { status: 400 });
    }
    const usage = await db.query("SELECT COALESCE(SUM(byte_size),0)::bigint AS used FROM media_objects WHERE owner_id=$1", [user.id]);
    if (Number(usage.rows[0]?.used ?? 0) + byteSize > 2 * 1024 * 1024 * 1024) {
      return NextResponse.json({ ok: false, message: "Your BDGRAM media storage quota is 2 GB." }, { status: 413 });
    }
    const id = randomUUID();
    const key = `${user.id}/${id}`;
    const uploadUrl = await createUploadUrl(key, contentType, byteSize);
    await db.query(
      `INSERT INTO media_objects(id,owner_id,storage_key,mime_type,byte_size,moderation_state)
       VALUES($1,$2,$3,$4,$5,'pending')`,
      [id,user.id,key,contentType,byteSize],
    );
    return NextResponse.json({ ok: true, mediaId: id, uploadUrl, method: "PUT", headers: { "Content-Type": contentType }, expiresIn: 300 }, { status: 201 });
  } catch (error) {
    const status = error instanceof AuthError ? error.status : 503;
    return NextResponse.json({ ok: false, message: error instanceof AuthError ? error.message : "Media storage is temporarily unavailable." }, { status });
  }
}

export async function PATCH(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ ok: false, message: "Sign in required." }, { status: 401 });
  try {
    await rateLimit(`media-complete:${user.id}`, 30, 60);
    const body = await request.json();
    const mediaId = String(body.mediaId ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(mediaId)) return NextResponse.json({ ok: false, message: "Invalid media upload." }, { status: 400 });
    const found = await db.query(
      "SELECT id,storage_key,mime_type,byte_size,moderation_state FROM media_objects WHERE id=$1 AND owner_id=$2",
      [mediaId,user.id],
    );
    if (!found.rowCount) return NextResponse.json({ ok: false, message: "Upload not found." }, { status: 404 });
    if (found.rows[0].moderation_state === "approved") return NextResponse.json({ ok: true, mediaId });
    const sourceKey = found.rows[0].storage_key as string;
    const head = await inspectStoredObject(sourceKey);
    if (Number(head.ContentLength ?? 0) !== Number(found.rows[0].byte_size) || head.ContentType !== found.rows[0].mime_type) {
      return NextResponse.json({ ok: false, message: "Uploaded file did not match its declared size or type." }, { status: 400 });
    }
    // Promote to a server-only key before approval. A still-valid upload URL can
    // overwrite only the temporary key, never the approved object.
    const verifiedKey = `${user.id}/verified/${mediaId}`;
    await promoteStoredObject(sourceKey, verifiedKey);
    const verifiedHead = await inspectStoredObject(verifiedKey);
    const prefix = await readObjectPrefix(verifiedKey);
    if (Number(verifiedHead.ContentLength ?? 0) !== Number(found.rows[0].byte_size) ||
        verifiedHead.ContentType !== found.rows[0].mime_type ||
        !signatureMatches(found.rows[0].mime_type, prefix)) {
      await removeStoredObject(sourceKey);
      await removeStoredObject(verifiedKey);
      await db.query("DELETE FROM media_objects WHERE id=$1 AND owner_id=$2 AND moderation_state='pending'", [mediaId,user.id]);
      return NextResponse.json({ ok: false, message: "The uploaded file contents do not match the selected file type." }, { status: 400 });
    }
    await db.query(
      "UPDATE media_objects SET storage_key=$1, moderation_state='approved' WHERE id=$2 AND owner_id=$3 AND moderation_state='pending'",
      [verifiedKey,mediaId,user.id],
    );
    await removeStoredObject(sourceKey);
    return NextResponse.json({ ok: true, mediaId });
  } catch (error) {
    const status = error instanceof AuthError ? error.status : 503;
    return NextResponse.json({ ok: false, message: error instanceof AuthError ? error.message : "Could not verify the uploaded file." }, { status });
  }
}

export async function GET(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ ok: false, message: "Sign in required." }, { status: 401 });
  try {
    const mediaId = new URL(request.url).searchParams.get("id") ?? "";
    if (!/^[0-9a-f-]{36}$/i.test(mediaId)) return NextResponse.json({ ok: false, message: "Invalid media file." }, { status: 400 });
    const found = await db.query(
      `SELECT m.storage_key,m.mime_type
       FROM media_objects m
       WHERE m.id=$1 AND m.moderation_state='approved'
         AND (m.owner_id=$2 OR EXISTS (
           SELECT 1 FROM message_media mm
           JOIN messages msg ON msg.id=mm.message_id
           JOIN conversation_members cm ON cm.conversation_id=msg.conversation_id
           WHERE mm.media_id=m.id AND cm.user_id=$2 AND msg.deleted_at IS NULL
         ) OR EXISTS (
           SELECT 1 FROM conversations conv
           JOIN conversation_members cm ON cm.conversation_id=conv.id
           WHERE conv.avatar_media_id=m.id AND cm.user_id=$2
         ) OR EXISTS (
           SELECT 1 FROM stories s
           WHERE s.media_id=m.id AND s.expires_at>now()
             AND (s.user_id=$2 OR s.visibility='everyone' OR
                  (s.visibility='contacts' AND EXISTS(
                    SELECT 1 FROM user_contacts uc WHERE uc.owner_id=$2 AND uc.contact_user_id=s.user_id
                  )))
         ))
       LIMIT 1`,
      [mediaId,user.id],
    );
    if (!found.rowCount) return NextResponse.json({ ok: false, message: "Media not found or access denied." }, { status: 404 });
    const url = await createDownloadUrl(found.rows[0].storage_key);
    return NextResponse.json({ ok: true, url, contentType: found.rows[0].mime_type, expiresIn: 120 }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ ok: false, message: "Media download is temporarily unavailable." }, { status: 503 });
  }
}

export async function DELETE(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ ok: false, message: "Sign in required." }, { status: 401 });
  try {
    const body = await request.json();
    const mediaId = String(body.mediaId ?? "");
    const found = await db.query(
      `SELECT m.storage_key FROM media_objects m
       WHERE m.id=$1 AND m.owner_id=$2
         AND NOT EXISTS (SELECT 1 FROM message_media mm WHERE mm.media_id=m.id)`,
      [mediaId,user.id],
    );
    if (!found.rowCount) return NextResponse.json({ ok: false, message: "Media not found or already attached to a message." }, { status: 404 });
    await removeStoredObject(found.rows[0].storage_key);
    await db.query("DELETE FROM media_objects WHERE id=$1 AND owner_id=$2", [mediaId,user.id]);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, message: "Could not delete the uploaded media." }, { status: 503 });
  }
}

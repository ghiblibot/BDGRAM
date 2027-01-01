import { NextResponse } from "next/server";

export const runtime = "nodejs";

// Registration email OTP is intentionally disabled. OTP is reserved for password recovery only.
export async function POST() {
  return NextResponse.json({ ok: false, message: "Email verification codes are not used for registration. Use Forgot password only if you need to recover your account." }, { status: 410 });
}

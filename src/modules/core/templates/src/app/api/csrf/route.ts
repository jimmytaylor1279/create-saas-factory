import { NextResponse } from "next/server";
import { generateCsrfToken } from "@/lib/csrf";

/**
 * GET /api/csrf — Set a CSRF token cookie (double-submit cookie pattern).
 * The token is set as a SameSite=Strict, non-httpOnly cookie so the client
 * can read it from document.cookie and send it as the x-csrf-token header.
 * Returns { ok: true } — the token is NOT in the response body.
 */
export async function GET() {
  await generateCsrfToken();
  return NextResponse.json({ ok: true });
}

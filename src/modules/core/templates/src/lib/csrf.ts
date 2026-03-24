import { randomBytes, createHash, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";

const CSRF_COOKIE = "csrf_token";
const CSRF_HEADER = "x-csrf-token";

/**
 * Generate a CSRF token and set it as a SameSite=Strict cookie.
 * Uses the double-submit cookie pattern: the cookie is readable by JS
 * (not httpOnly) so the client can send it as the x-csrf-token header.
 * Security relies on SameSite + the fact that cross-origin attackers
 * cannot read cookies from another domain.
 */
export async function generateCsrfToken(): Promise<void> {
  const token = randomBytes(32).toString("hex");
  const cookieStore = await cookies();
  cookieStore.set(CSRF_COOKIE, token, {
    httpOnly: false, // Client JS must read this for the double-submit pattern
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60, // 1 hour
  });
}

/**
 * Validate CSRF token: compare the cookie value against the x-csrf-token header.
 * Both must be present and match (double-submit cookie pattern).
 */
export async function validateCsrfToken(request: Request): Promise<boolean> {
  const headerToken = request.headers.get(CSRF_HEADER);
  if (!headerToken) return false;

  const cookieStore = await cookies();
  const cookieToken = cookieStore.get(CSRF_COOKIE)?.value;
  if (!cookieToken) return false;

  // Constant-time comparison via hashing + timingSafeEqual
  const a = createHash("sha256").update(headerToken).digest("hex");
  const b = createHash("sha256").update(cookieToken).digest("hex");
  return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

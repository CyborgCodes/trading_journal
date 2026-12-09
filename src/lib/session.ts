// Single-user password login. Works in both proxy.ts and server actions (Web Crypto only).

export const SESSION_COOKIE = "td_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 365; // stay logged in on your phone for a year

/** Auth is required whenever APP_PASSWORD is set, and always in production. */
export function authRequired() {
  return !!process.env.APP_PASSWORD || process.env.NODE_ENV === "production";
}

/** Session token = HMAC(password, label). Changing APP_PASSWORD logs every device out. */
export async function expectedToken(): Promise<string | null> {
  const pw = process.env.APP_PASSWORD;
  if (!pw) return null;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(pw),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode("trading-diary-session-v1"));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function isValidSession(token: string | undefined) {
  if (!authRequired()) return true;
  const expected = await expectedToken();
  return !!expected && !!token && safeEqual(token, expected);
}

import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { kv, type KeyValueStore } from "@/lib/redis";

export const ADMIN_COOKIE = "sg_admin";
export const ADMIN_SESSION_S = 8 * 60 * 60;

/** Session tokens are random and live only on the server, so the cookie says nothing about the password. */
const TOKEN_BYTES = 32;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

function sha256(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

/** Constant-time comparison that also hides the expected length. */
export function passwordMatches(given: string, expected: string): boolean {
  return timingSafeEqual(sha256(given), sha256(expected));
}

/** Only a hash of the token is stored, so a copy of the store does not hold working sessions. */
function sessionKey(token: string): string {
  return `admin:session:${sha256(token).toString("hex")}`;
}

/** Starts a session after a correct password and returns the token for the cookie. */
export async function createAdminSession(store: KeyValueStore = kv()): Promise<string> {
  const token = randomBytes(TOKEN_BYTES).toString("base64url");
  await store.set(sessionKey(token), 1, ADMIN_SESSION_S);
  return token;
}

/** True only for a token this server handed out and that has not expired. */
export async function isAdminSession(token: string | undefined, store: KeyValueStore = kv()): Promise<boolean> {
  if (!token || !TOKEN_PATTERN.test(token)) return false;
  return (await store.get<number>(sessionKey(token))) === 1;
}

import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const ADMIN_COOKIE = "sg_admin";
export const ADMIN_SESSION_S = 8 * 60 * 60;

function sha256(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

/** Constant-time comparison that also hides the expected length. */
export function passwordMatches(given: string, expected: string): boolean {
  return timingSafeEqual(sha256(given), sha256(expected));
}

function sign(expiresAt: number, secret: string): string {
  return createHmac("sha256", secret).update(`admin:${expiresAt}`).digest("base64url");
}

export function createAdminToken(secret: string, nowMs: number): string {
  const expiresAt = Math.floor(nowMs / 1000) + ADMIN_SESSION_S;
  return `${expiresAt}.${sign(expiresAt, secret)}`;
}

export function verifyAdminToken(token: string | undefined, secret: string | undefined, nowMs: number): boolean {
  if (!token || !secret) return false;
  const [expRaw, signature] = token.split(".");
  const expiresAt = Number(expRaw);
  if (!Number.isInteger(expiresAt) || !signature || expiresAt < Math.floor(nowMs / 1000)) return false;
  const expected = Buffer.from(sign(expiresAt, secret));
  const actual = Buffer.from(signature);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

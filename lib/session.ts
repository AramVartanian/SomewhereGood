import type { NextRequest } from "next/server";

export const SESSION_COOKIE = "sg_sid";
const SESSION_ID = /^[0-9a-f-]{36}$/;

/** Anonymous session id set by middleware. Used only to group events. */
export function sessionIdFrom(req: NextRequest): string | null {
  const value = req.cookies.get(SESSION_COOKIE)?.value ?? null;
  return value && SESSION_ID.test(value) ? value : null;
}

import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE, ADMIN_SESSION_S, createAdminToken, passwordMatches } from "@/lib/admin-auth";
import { allow, clientIp } from "@/lib/ratelimit";

export async function POST(req: NextRequest) {
  const loginUrl = new URL("/admin/login", req.url);
  const secret = process.env.ADMIN_PASSWORD;
  if (!secret) {
    loginUrl.searchParams.set("error", "config");
    return NextResponse.redirect(loginUrl, 303);
  }
  if (!(await allow("admin", clientIp(req.headers)))) {
    loginUrl.searchParams.set("error", "limit");
    return NextResponse.redirect(loginUrl, 303);
  }

  const form = await req.formData();
  const password = String(form.get("password") ?? "");
  if (!passwordMatches(password, secret)) {
    loginUrl.searchParams.set("error", "wrong");
    return NextResponse.redirect(loginUrl, 303);
  }

  const res = NextResponse.redirect(new URL("/admin", req.url), 303);
  res.cookies.set(ADMIN_COOKIE, createAdminToken(secret, Date.now()), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: ADMIN_SESSION_S,
  });
  return res;
}

/** Close to Zurich users and to the Neon database. */
export const preferredRegion = "fra1";

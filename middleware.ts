import { NextResponse, type NextRequest } from "next/server";
import { isForeignWrite } from "@/lib/sameSite";
import { SESSION_COOKIE } from "@/lib/session";

const ONE_YEAR_S = 60 * 60 * 24 * 365;

export function middleware(req: NextRequest) {
  if (req.nextUrl.pathname.startsWith("/api/") && isForeignWrite(req.method, req.headers)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const res = NextResponse.next();
  if (!req.cookies.has(SESSION_COOKIE)) {
    res.cookies.set(SESSION_COOKIE, crypto.randomUUID(), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: ONE_YEAR_S,
      path: "/",
    });
  }
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/photo).*)"],
};

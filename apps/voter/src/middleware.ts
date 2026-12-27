import { type NextRequest, NextResponse } from "next/server";
import { DEVICE_COOKIE } from "./lib/device-cookie";

const ONE_YEAR = 60 * 60 * 24 * 365;

/** Gives every new device an anonymous id, so voting needs no sign-up. */
export function middleware(request: NextRequest) {
  if (request.cookies.has(DEVICE_COOKIE)) return NextResponse.next();

  const id = crypto.randomUUID();
  // Set on the request too, so the page rendering this first visit already sees it.
  request.cookies.set(DEVICE_COOKIE, id);
  const response = NextResponse.next({ request });
  response.cookies.set(DEVICE_COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: ONE_YEAR,
    path: "/",
  });
  return response;
}

export const config = {
  // Not on preview images: a cookie on the response would stop them being cached.
  matcher: ["/((?!_next/|icons/|favicon.png|manifest.json|sw.js|api/og/).*)"],
};

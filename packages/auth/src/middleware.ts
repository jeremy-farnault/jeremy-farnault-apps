import { type NextRequest, NextResponse } from "next/server";

/**
 * What every app serves without a session: the public changelog, the auth API, and the files
 * the browser fetches on its own (service worker, manifest, icons), which installing the app
 * needs.
 */
const BASE_PUBLIC_PATHS = [
  "/changelog",
  "/api/auth",
  "/sw.js",
  "/manifest.json",
  "/icons",
  "/favicon.ico",
  "/favicon.png",
  "/background.svg",
];

/**
 * The one matcher every app's middleware uses. Next needs `config.matcher` as a literal in the
 * app's own file, so this is documentation: copy it as is.
 */
export const AUTH_MATCHER = "/((?!_next/static|_next/image).*)";

/** Whether `path` is `prefix` itself or under it (`/api/auth/x`, never `/api/authx`). */
function isUnder(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`);
}

export function isPublicPath(path: string, extra: readonly string[] = []): boolean {
  return [...BASE_PUBLIC_PATHS, ...extra].some((prefix) => isUnder(path, prefix));
}

/**
 * The apps' middleware: no session cookie sends the visitor to sign-in, coming back here
 * afterwards. It only checks that the cookie exists; pages check the session itself
 * (`requireUserId`). `publicPaths` adds the app's own open routes, e.g. a cron route that
 * checks its own bearer token.
 */
export function createAuthMiddleware({
  publicPaths = [],
}: { publicPaths?: readonly string[] } = {}) {
  return function middleware(request: NextRequest) {
    if (isPublicPath(request.nextUrl.pathname, publicPaths)) return NextResponse.next();
    const sessionCookie =
      request.cookies.get("better-auth.session_token") ??
      request.cookies.get("__Secure-better-auth.session_token");
    if (sessionCookie) return NextResponse.next();
    const authUrl = process.env.NEXT_PUBLIC_AUTH_URL ?? "http://localhost:3003";
    return NextResponse.redirect(
      `${authUrl}/login?redirect=${encodeURIComponent(request.nextUrl.href)}`
    );
  };
}

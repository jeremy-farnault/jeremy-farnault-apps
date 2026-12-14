import { createAuthMiddleware } from "@jf/auth/middleware";

// Its API routes check the session themselves and answer 401, not a redirect.
export const middleware = createAuthMiddleware({ publicPaths: ["/api"] });

// Next reads the matcher from this file, so it is a literal: AUTH_MATCHER in @jf/auth/middleware.
export const config = { matcher: ["/((?!_next/static|_next/image).*)"] };

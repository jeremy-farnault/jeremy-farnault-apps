import { createAuthMiddleware } from "@jf/auth/middleware";

// The cron route checks its own bearer token.
export const middleware = createAuthMiddleware({ publicPaths: ["/api/cron"] });

// Next reads the matcher from this file, so it is a literal: AUTH_MATCHER in @jf/auth/middleware.
export const config = { matcher: ["/((?!_next/static|_next/image).*)"] };

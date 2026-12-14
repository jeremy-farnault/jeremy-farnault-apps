import { createAuthMiddleware } from "@jf/auth/middleware";

export const middleware = createAuthMiddleware();

// Next reads the matcher from this file, so it is a literal: AUTH_MATCHER in @jf/auth/middleware.
export const config = { matcher: ["/((?!_next/static|_next/image).*)"] };

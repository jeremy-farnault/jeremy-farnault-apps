import { auth } from "@jf/auth";
import { isTrustedOrigin } from "@jf/auth/origins";

// The apps call this route from their own subdomains (session reads, sign-out), so a trusted
// origin gets CORS headers with credentials. The same origins Better Auth trusts.

function withCors(response: Response, origin: string): Response {
  const headers = new Headers(response.headers);
  headers.set("Access-Control-Allow-Origin", origin);
  headers.set("Access-Control-Allow-Credentials", "true");
  headers.set("Vary", "Origin");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function handle(request: Request): Promise<Response> {
  const origin = request.headers.get("origin");
  const response = await auth.handler(request);
  return isTrustedOrigin(origin) ? withCors(response, origin) : response;
}

export { handle as GET, handle as POST };

export async function OPTIONS(request: Request) {
  const origin = request.headers.get("origin");
  if (!isTrustedOrigin(origin)) return new Response(null, { status: 403 });
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Credentials": "true",
      "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      Vary: "Origin",
    },
  });
}

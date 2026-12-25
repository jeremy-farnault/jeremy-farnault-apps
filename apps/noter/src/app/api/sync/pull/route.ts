import { parsePullParams, pullChanges } from "@/lib/sync-pull";
import { auth } from "@jf/auth";
import { dbRead } from "@jf/db";
import { NextResponse } from "next/server";

// GET /api/sync/pull?since=<ISO>&manifestHash=<hash>&v=1: what changed since the client's last
// pull. Signed out is a 401 with a JSON body, never a redirect: the browser's sync tells them
// apart from being offline.
export async function GET(request: Request) {
  const now = new Date();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const params = parsePullParams(new URL(request.url));
  if ("upgradeRequired" in params) {
    return NextResponse.json({ upgradeRequired: true }, { status: 409 });
  }
  if ("error" in params) return NextResponse.json({ error: params.error }, { status: 400 });

  const body = await pullChanges(dbRead, session.user.id, params, now);
  return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
}

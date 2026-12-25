import { parsePushBody, pushOps } from "@/lib/server/push";
import { auth } from "@jf/auth";
import { NextResponse } from "next/server";

// POST /api/sync/push, body { v: 1, ops: Envelope[] }: the device's queued changes, applied in
// order, one result each (OpResult[]). One session check for the whole batch. Signed out is a
// 401 with a JSON body; another protocol version a 409 { upgradeRequired: true }, like the pull.
// Changes queued by another account than the one signed in are a 409 { wrongUser: true }: the
// device sets them aside instead of saving them in the wrong account.
export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = parsePushBody(body);
  if ("upgradeRequired" in parsed) {
    return NextResponse.json({ upgradeRequired: true }, { status: 409 });
  }
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });

  if (parsed.userId !== session.user.id) {
    return NextResponse.json({ wrongUser: true }, { status: 409 });
  }
  const results = await pushOps(session.user.id, parsed.ops);
  return NextResponse.json(results, { headers: { "Cache-Control": "no-store" } });
}

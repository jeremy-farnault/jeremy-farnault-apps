import { db } from "@jf/db";
import { type BadgeStatus, badgeStatus } from "@jf/furyo-logic";
import { NextResponse } from "next/server";

import { isAppOrigin } from "@/lib/cors";
import { preflight, withSession } from "@/lib/route";
import { loadSave } from "@/lib/saves";

// The furyo badge's status (ticket 15), polled by every monorepo app with the shared session
// cookie. Catches the stored furyo up to now with the game logic, without saving him, and
// returns only what the badge needs:
//   { status: "none" }                                     no furyo yet: the badge opens a new game
//   { status: "furyo", name, gender, needsYou, over }      needsYou: a vital under 25%, game over, or a graduation not seen yet
//   { status: "unknown" }                                  a save newer than packages/furyo-logic
export const GET = withSession(isAppOrigin, async (_request, userId) => {
  const saved = await loadSave(db, userId);
  const status = saved ? safeBadgeStatus(saved.state) : ({ status: "none" } as const);
  return NextResponse.json(status, { headers: { "Cache-Control": "no-store" } });
});

/** A save the logic can't catch up (it shouldn't get stored, see the PUT) reads as unknown. */
function safeBadgeStatus(state: unknown): BadgeStatus {
  try {
    return badgeStatus(state, Date.now());
  } catch (error) {
    console.error("[furyo-api] unreadable save", error);
    return { status: "unknown" };
  }
}

export const OPTIONS = preflight(isAppOrigin, "GET, OPTIONS");

import { voterService } from "@/service";
import { NextResponse } from "next/server";

/**
 * Saves every pool's leaderboard positions, for weekly trends. Vercel Cron calls this once a
 * day with the project's CRON_SECRET; anyone else is turned away.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const pools = await voterService().takeSnapshots();
  return NextResponse.json({ pools });
}

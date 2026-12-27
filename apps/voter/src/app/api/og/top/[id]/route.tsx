import { threeCard } from "@/lib/og-card";
import { voterService } from "@/service";

/** A shared top 10's link preview: its first three photos. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const shared = await voterService().sharedTop((await params).id);
  if (!shared) return new Response("Not found", { status: 404 });
  return threeCard({
    title: "Someone's top 10",
    subtitle: `${shared.poolName} · who would make yours?`,
    people: shared.people,
  });
}

import { personCard } from "@/lib/og-card";
import { bestRank } from "@/lib/person-headline";
import { voterService } from "@/service";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A person's link preview: photo, name and best rank. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const page = UUID.test(id) ? await voterService().getPerson(id) : null;
  if (!page) return new Response("Not found", { status: 404 });
  return personCard({
    name: page.name,
    photoUrl: page.photos[0]?.url ?? null,
    headline: bestRank(page.standings),
  });
}

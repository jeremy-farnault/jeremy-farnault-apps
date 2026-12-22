import type { ClasserCardData } from "@/components/classer-card";
import { ClassersGrid } from "@/components/classers-grid";
import { getClassers, parseSort } from "@/lib/queries";
import { requireUserId } from "@jf/auth";
import { publicUrl } from "@jf/storage";

export default async function ClasserPage({
  searchParams,
}: {
  searchParams: Promise<{ sort?: string }>;
}) {
  const userId = await requireUserId("classer");

  const { sort: sortParam } = await searchParams;
  const sort = parseSort(sortParam);
  const { classers, nextCursor } = await getClassers(userId, sort, null);

  const cardClassers: ClasserCardData[] = classers.map((c) => ({
    id: c.id,
    name: c.name,
    description: c.description,
    imageKey: c.imageKey,
    imageUrl: c.imageKey ? publicUrl(c.imageKey) : null,
    itemCount: c.itemCount,
    updatedAt: c.updatedAt,
  }));

  return (
    <main className="w-full px-4 pt-6 pb-floating">
      {/* Keyed by the sort: a new sort starts the list over from its first page. */}
      <ClassersGrid
        key={sort}
        initialClassers={cardClassers}
        initialNextCursor={nextCursor}
        sort={sort}
      />
    </main>
  );
}

import { ArchivedClassersGrid } from "@/components/archived-classers-grid";
import { getArchivedClassers } from "@/lib/queries";
import { getPublicImageUrl } from "@/lib/s3-url";
import { requireUserId } from "@jf/auth";

export default async function ArchivePage() {
  const userId = await requireUserId("classer");
  const rows = await getArchivedClassers(userId);
  const classers = rows.map((c) => ({
    id: c.id,
    name: c.name,
    description: c.description,
    imageKey: c.imageKey,
    imageUrl: c.imageKey ? getPublicImageUrl(c.imageKey) : null,
    itemCount: c.itemCount,
    updatedAt: c.updatedAt,
  }));
  return (
    <main className="w-full">
      <ArchivedClassersGrid classers={classers} />
    </main>
  );
}

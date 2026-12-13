import { ArchiveGrid } from "@/components/archive-grid";
import { Breadcrumb } from "@/components/breadcrumb";
import { getArchivedFolders, getArchivedNotes } from "@/lib/queries";
import { requireUserId } from "@jf/auth";

export default async function ArchivePage() {
  const userId = await requireUserId("noter");

  const [folders, notes] = await Promise.all([
    getArchivedFolders(userId),
    getArchivedNotes(userId),
  ]);

  return (
    <ArchiveGrid
      folders={folders}
      notes={notes}
      breadcrumb={<Breadcrumb crumbs={[{ id: "archive", name: "Archive", href: "/archive" }]} />}
    />
  );
}

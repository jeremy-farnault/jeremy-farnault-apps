import { Breadcrumb } from "@/components/breadcrumb";
import { ItemsGrid } from "@/components/items-grid";
import {
  type SortOption,
  computeFolderEffectiveDates,
  getAllFolders,
  getAllNotesMinimal,
  getFolderById,
  getFolderContents,
  getFolderCrumbs,
} from "@/lib/queries";
import { requireUserId } from "@jf/auth";
import { notFound } from "next/navigation";

type Props = {
  params: Promise<{ folderId: string }>;
  searchParams: Promise<{ sort?: string }>;
};

export default async function FolderPage({ params, searchParams }: Props) {
  const { folderId } = await params;
  const { sort: sortParam } = await searchParams;

  const userId = await requireUserId("noter");

  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!UUID_RE.test(folderId)) notFound();

  // All at once: each query is its own request to the database.
  const [folder, { folders, notes }, allFolders, allNotesMinimal] = await Promise.all([
    getFolderById(userId, folderId),
    getFolderContents(userId, folderId),
    getAllFolders(userId),
    getAllNotesMinimal(userId),
  ]);
  if (!folder) notFound();
  // The folder itself joins the list: an archived folder isn't in allFolders.
  const crumbs = getFolderCrumbs(folderId, [folder, ...allFolders]);

  const sort = (sortParam as SortOption | undefined) ?? "modified-desc";
  const folderEffectiveDates = computeFolderEffectiveDates(allFolders, allNotesMinimal);

  return (
    <ItemsGrid
      folders={folders}
      notes={notes}
      sort={sort}
      breadcrumb={<Breadcrumb crumbs={crumbs} />}
      currentFolderId={folderId}
      allFolders={allFolders}
      folderEffectiveDates={folderEffectiveDates}
    />
  );
}

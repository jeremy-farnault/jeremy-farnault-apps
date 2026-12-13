import { Breadcrumb } from "@/components/breadcrumb";
import { ItemsGrid } from "@/components/items-grid";
import {
  type SortOption,
  computeFolderEffectiveDates,
  getAllFolders,
  getAllNotesMinimal,
  getFolderContents,
} from "@/lib/queries";
import { requireUserId } from "@jf/auth";

type Props = {
  searchParams: Promise<{ sort?: string }>;
};

export default async function RootPage({ searchParams }: Props) {
  const { sort: sortParam } = await searchParams;

  const userId = await requireUserId("noter");

  const [{ folders, notes }, allFolders, allNotesMinimal] = await Promise.all([
    getFolderContents(userId, null),
    getAllFolders(userId),
    getAllNotesMinimal(userId),
  ]);

  const sort = (sortParam as SortOption | undefined) ?? "modified-desc";
  const folderEffectiveDates = computeFolderEffectiveDates(allFolders, allNotesMinimal);

  return (
    <ItemsGrid
      allFolders={allFolders}
      breadcrumb={<Breadcrumb crumbs={[]} />}
      currentFolderId={null}
      folders={folders}
      notes={notes}
      sort={sort}
      folderEffectiveDates={folderEffectiveDates}
    />
  );
}

export function computeFolderEffectiveDates(
  allFolders: { id: string; parentFolderId: string | null; updatedAt: Date; createdAt: Date }[],
  allNotes: { parentFolderId: string | null; updatedAt: Date }[]
): Record<string, number> {
  const result: Record<string, number> = {};

  for (const folder of allFolders) {
    const descendants = new Set(getDescendantIds(folder.id, allFolders));
    let maxTime = folder.createdAt.getTime();
    for (const note of allNotes) {
      if (note.parentFolderId && descendants.has(note.parentFolderId)) {
        maxTime = Math.max(maxTime, note.updatedAt.getTime());
      }
    }
    result[folder.id] = maxTime;
  }

  return result;
}

export function getDescendantIds(
  folderId: string,
  allFolders: { id: string; parentFolderId: string | null }[]
): string[] {
  const children = allFolders.filter((f) => f.parentFolderId === folderId);
  return [folderId, ...children.flatMap((c) => getDescendantIds(c.id, allFolders))];
}

/**
 * The folders from the root down to `folderId` (included), for the breadcrumb. Stops where an
 * ancestor is missing from `allFolders` (archived, or not this user's), and never loops.
 */
export function getFolderCrumbs(
  folderId: string,
  allFolders: { id: string; name: string; parentFolderId: string | null }[]
): { id: string; name: string }[] {
  const byId = new Map(allFolders.map((f) => [f.id, f]));
  const crumbs: { id: string; name: string }[] = [];
  const seen = new Set<string>();
  let current = byId.get(folderId);
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    crumbs.unshift({ id: current.id, name: current.name });
    current = current.parentFolderId ? byId.get(current.parentFolderId) : undefined;
  }
  return crumbs;
}

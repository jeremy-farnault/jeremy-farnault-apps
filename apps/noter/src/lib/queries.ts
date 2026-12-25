import { dbRead, folders } from "@jf/db";
import { and, eq, isNull } from "drizzle-orm";
import type { Folder } from "./types";

// The server's reads that are left (the server actions check folders with it): the screens read
// the device's store (lib/local) since Local First ticket 10, and search is /api/search.

export type { Folder, Note, Reminder } from "./types";

export async function getAllFolders(userId: string): Promise<Folder[]> {
  return dbRead
    .select()
    .from(folders)
    .where(and(eq(folders.userId, userId), isNull(folders.archivedAt)));
}

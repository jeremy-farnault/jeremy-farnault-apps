// Which view a path names. Pure, so the service worker (src/sw.ts) shares it with the page.

export type View =
  | { kind: "folder"; folderId: string | null }
  | { kind: "note"; noteId: string }
  | { kind: "archive" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The view a path shows, or null for a path that names nothing (not an id). */
export function parseView(pathname: string): View | null {
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length === 0) return { kind: "folder", folderId: null };
  if (parts.length === 1 && parts[0] === "archive") return { kind: "archive" };
  if (parts.length === 1 && parts[0] && UUID.test(parts[0])) {
    return { kind: "folder", folderId: parts[0] };
  }
  if (parts.length === 2 && parts[0] === "note" && parts[1] && UUID.test(parts[1])) {
    return { kind: "note", noteId: parts[1] };
  }
  return null;
}

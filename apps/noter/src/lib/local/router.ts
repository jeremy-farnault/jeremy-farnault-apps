// Noter's own navigation. The pages are one static shell (`NoterApp`); moving between folders,
// notes and the archive changes the URL with `history.pushState` (Next keeps `usePathname` in
// step) instead of asking the server for a page. The routes stay, as deep-link entry points.

import type { MouseEvent } from "react";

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

export function folderHref(folderId: string | null): string {
  return folderId ? `/${folderId}` : "/";
}

export function navigate(href: string): void {
  if (href === window.location.pathname) return;
  window.history.pushState(null, "", href);
  window.scrollTo(0, 0);
}

/**
 * For a real `<a href>`: a plain click navigates in the shell; a middle click, or one with a
 * modifier, keeps the browser's behaviour (new tab, copy link).
 */
export function onShellLinkClick(event: MouseEvent<HTMLAnchorElement>): void {
  if (event.defaultPrevented || event.button !== 0) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  navigate(event.currentTarget.getAttribute("href") ?? "/");
}

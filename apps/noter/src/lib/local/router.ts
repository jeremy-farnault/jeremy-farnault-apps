// Noter's own navigation. The pages are one static shell (`NoterApp`); moving between folders,
// notes and the archive changes the URL with `history.pushState` (Next keeps `usePathname` in
// step) instead of asking the server for a page. The routes stay, as deep-link entry points.

import type { MouseEvent } from "react";

export { type View, parseView } from "./view";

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

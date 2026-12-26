import { ShellLink } from "./shell-link";

/** Cards' outlines while the store answers (a few milliseconds) or fills for the first time. */
export function SkeletonGrid() {
  return (
    <div className="w-full px-4 pt-6" aria-busy="true" aria-label="Loading notes">
      <div className="mb-5 h-9 w-32 rounded-control bg-(--lift-150)" />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: fixed placeholders
            key={i}
            className="h-[150px] animate-pulse rounded-card border border-(--border) bg-(--lift-150)"
          />
        ))}
      </div>
    </div>
  );
}

/** A folder or note that isn't on this device once it has synced: deleted, or someone else's. */
export function Missing({ what }: { what: "folder" | "note" | "page" }) {
  return (
    <main className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center gap-4 px-4 py-16 text-center">
      <h1 className="text-lg font-semibold text-(--text)">Nothing here</h1>
      <p className="text-sm text-(--text-muted)">
        {what === "page"
          ? "This page doesn't exist."
          : `This ${what} doesn't exist, or it has been deleted.`}
      </p>
      <ShellLink
        href="/"
        className="text-sm font-medium text-(--text) underline underline-offset-4"
      >
        Back to the start
      </ShellLink>
    </main>
  );
}

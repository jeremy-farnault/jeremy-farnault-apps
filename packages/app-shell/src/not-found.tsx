import Link from "next/link";

/** An app's 404: its `not-found.tsx` re-exports it. */
export function AppNotFound() {
  return (
    <main className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center gap-4 px-4 py-16 text-center">
      <h1 className="text-lg font-semibold text-(--text)">Nothing here</h1>
      <p className="text-sm text-(--text-muted)">
        This page doesn't exist, or it has been deleted.
      </p>
      <Link href="/" className="text-sm font-medium text-(--text) underline underline-offset-4">
        Back to the start
      </Link>
    </main>
  );
}

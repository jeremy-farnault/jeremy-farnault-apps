"use client";

import { Button } from "@jf/ui";

interface AppErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

/** What a route shows when it fails to load: an app's `error.tsx` re-exports it. */
export function AppError({ error, reset }: AppErrorProps) {
  return (
    <div className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center gap-4 px-4 py-16 text-center">
      <h2 className="text-lg font-semibold text-(--text)">Something went wrong</h2>
      <p className="text-sm text-(--text-muted)">{error.message || "The page couldn't load."}</p>
      <Button type="button" variant="outline" onClick={reset}>
        Try again
      </Button>
    </div>
  );
}

"use client";

import { Button } from "@jf/ui";

type Props = {
  error: Error & { digest?: string };
  reset: () => void;
};

/** What every Noter route shows when its page fails to load. */
export function RouteError({ error, reset }: Props) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-16 text-center">
      <h2 className="text-lg font-semibold text-(--text)">Something went wrong</h2>
      <p className="text-sm text-(--text-muted)">{error.message || "The page couldn't load."}</p>
      <Button type="button" variant="outline" onClick={reset}>
        Try again
      </Button>
    </div>
  );
}

import { Suspense } from "react";

/** The auth app's centred page, as the login page draws it, around one form. */
export function AuthPage({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-[1024px] flex-col items-center justify-center px-4 py-16">
      <div className="flex w-full max-w-sm flex-col gap-3">
        <Suspense>{children}</Suspense>
      </div>
    </main>
  );
}

export const SUBMIT =
  "h-11 w-full rounded-control bg-(--magenta-400) px-3 text-sm font-medium text-(--text-on-strong-hue) disabled:opacity-50";

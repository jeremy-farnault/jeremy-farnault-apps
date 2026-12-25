import { NavTabs } from "./nav-tabs";

const block = "animate-pulse bg-(--surface-200)";

/** The page frame, shown the moment a tab or link is tapped, while the page loads. */
function Frame({ children }: { children: React.ReactNode }) {
  return (
    <main
      className="flex w-full max-w-xl flex-1 flex-col items-center gap-4 px-4 py-6"
      aria-busy="true"
    >
      <NavTabs />
      {children}
    </main>
  );
}

export function VoteSkeleton() {
  return (
    <Frame>
      <div className={`h-9 w-56 rounded-card ${block}`} />
      <div className={`h-6 w-40 rounded-control ${block}`} />
      <div className="grid w-full grid-cols-2 gap-3">
        <div className={`aspect-[3/4] w-full rounded-card ${block}`} />
        <div className={`aspect-[3/4] w-full rounded-card ${block}`} />
      </div>
    </Frame>
  );
}

export function LeaderboardSkeleton() {
  return (
    <Frame>
      <div className={`h-9 w-56 rounded-card ${block}`} />
      <div className={`h-9 w-full rounded-control ${block}`} />
      <div className="flex w-full flex-col gap-2">
        {Array.from({ length: 8 }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: placeholders never reorder.
          <div key={i} className={`h-16 w-full rounded-card ${block}`} />
        ))}
      </div>
    </Frame>
  );
}

export function PersonSkeleton() {
  return (
    <Frame>
      <div className="flex w-full flex-col gap-2">
        <div className={`h-8 w-48 rounded-control ${block}`} />
        <div className={`h-4 w-64 rounded-control ${block}`} />
      </div>
      <div className={`h-16 w-full rounded-card ${block}`} />
      <div className={`h-16 w-full rounded-card ${block}`} />
      <div className={`aspect-[3/4] w-full rounded-card ${block}`} />
    </Frame>
  );
}

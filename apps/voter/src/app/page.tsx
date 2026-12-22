import { MatchupView } from "@/components/matchup-view";
import { voterService } from "@/service";

// A fresh random matchup on every visit.
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const matchup = await voterService().nextMatchup("mixed");
  return (
    <main className="flex w-full max-w-xl flex-1 flex-col items-center gap-4 px-4 py-6">
      <p className="text-center text-sm text-(--text-subtle)">
        Who's better looking? Swipe or tap to vote.
      </p>
      {matchup ? (
        <MatchupView initial={matchup} />
      ) : (
        <p className="py-16 text-center text-(--text-subtle)">
          Nobody to vote on yet. Check back soon.
        </p>
      )}
    </main>
  );
}

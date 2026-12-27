import { AddPhotoForm } from "@/components/add-photo-form";
import { Matchups } from "@/components/matchups";
import { NavTabs } from "@/components/nav-tabs";
import { OccupationsLine } from "@/components/occupations-line";
import { PhotoCarousel } from "@/components/photo-carousel";
import { RankChart } from "@/components/rank-chart";
import { ShareButton } from "@/components/share-button";
import { signedInUserId } from "@/lib/auth-guards";
import { type PoolStanding, voterService } from "@/service";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function load(id: string) {
  return UUID.test(id) ? voterService().getPerson(id) : null;
}

/** "#4 Female", or the leaderboard's best spot for link previews. */
function headline(standings: PoolStanding[]): string | null {
  const ranked = standings.filter((s) => s.position !== null);
  const best = ranked.sort((a, b) => (a.position ?? 0) - (b.position ?? 0))[0];
  return best ? `#${best.position} in ${best.poolName}` : null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const page = await load((await params).id);
  if (!page) return {};
  const best = headline(page.standings);
  const description = best ? `${best} on Voter` : "Vote on Voter";
  const cover = page.photos[0];
  return {
    title: `${page.name} · Voter`,
    description,
    openGraph: {
      title: page.name,
      description,
      ...(cover && { images: [{ url: cover.url, alt: page.name }] }),
    },
  };
}

export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const page = await load((await params).id);
  if (!page) notFound();
  const signedIn = (await signedInUserId()) !== null;

  return (
    <main className="flex w-full max-w-xl flex-1 flex-col gap-5 px-4 py-6">
      <div className="flex justify-center">
        <NavTabs />
      </div>
      <PhotoCarousel photos={page.photos} name={page.name} />
      <header className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h1 className="text-2xl font-semibold">{page.name}</h1>
          <OccupationsLine
            occupations={page.occupations}
            countries={page.countries}
            living={page.living}
          />
        </div>
        <ShareButton title={page.name} />
      </header>

      <section className="flex flex-col gap-3">
        {page.standings.map((s) => (
          <article
            key={s.poolSlug}
            className="flex flex-col gap-3 rounded-card voter-card px-4 py-3"
          >
            <Link
              href={`/leaderboard?pool=${s.poolSlug}`}
              className="flex items-center justify-between gap-3 hover:underline"
            >
              <div className="flex flex-col">
                <span className="font-semibold">
                  {s.position === null ? "Not ranked yet" : `#${s.position}`} in {s.poolName}
                </span>
                {s.position !== null && s.countryPositions.length > 0 && (
                  <span className="text-sm text-(--text-subtle)">
                    {s.countryPositions.map((c) => `#${c.position} in ${c.country}`).join(" · ")}
                  </span>
                )}
              </div>
              <div className="flex flex-col items-end text-sm text-(--text-subtle)">
                <span>
                  {s.voteCount} vote{s.voteCount === 1 ? "" : "s"}
                </span>
                {s.winRate !== null && <span>{Math.round(s.winRate * 100)}% won</span>}
              </div>
            </Link>
            <RankChart history={s.history} />
            <Matchups best={s.bestMatchups} worst={s.worstMatchups} />
          </article>
        ))}
      </section>

      {signedIn && <AddPhotoForm personId={page.personId} />}

      <Link
        href={`/takedown?person=${page.personId}`}
        className="self-center text-xs text-(--text-subtle) hover:underline"
      >
        Are you {page.name}, or represent them? Request removal
      </Link>
    </main>
  );
}

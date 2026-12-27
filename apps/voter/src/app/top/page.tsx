import { NavTabs } from "@/components/nav-tabs";
import { ShareTopButton } from "@/components/share-top-button";
import { YourTopList } from "@/components/your-top-list";
import { currentVoter } from "@/lib/voter";
import { voterService } from "@/service";
import { DEFAULT_POOL, isPoolSlug } from "@/service/pools";
import Link from "next/link";

// Built from the voter's own votes, so it's never cached.
export const dynamic = "force-dynamic";

export const metadata = { title: "Your top 10" };

export default async function YourTopPage({
  searchParams,
}: {
  searchParams: Promise<{ pool?: string }>;
}) {
  const { pool } = await searchParams;
  const slug = pool && isPoolSlug(pool) ? pool : DEFAULT_POOL;
  const voter = await currentVoter();
  const top = await voterService().yourTop(voter?.voterId ?? "", slug);

  return (
    <main className="flex w-full max-w-xl flex-1 flex-col items-center gap-5 px-4 py-6">
      <NavTabs />
      <div className="text-center">
        <h1 className="text-2xl font-semibold">Your top 10</h1>
        <p className="text-sm text-(--text-muted)">
          {top.poolName} · from your {top.votes} vote{top.votes === 1 ? "" : "s"}
        </p>
      </div>
      <YourTopList top={top} />
      {top.people.length > 0 && <ShareTopButton poolSlug={top.poolSlug} />}
      <Link href="/" className="text-sm font-medium text-(--primary) hover:underline">
        Keep voting
      </Link>
    </main>
  );
}

import { YourTopList } from "@/components/your-top-list";
import { voterService } from "@/service";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";

// The list never changes once saved, except when someone is removed.
export const revalidate = 300;

const load = cache((id: string) => voterService().sharedTop(id));

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const shared = await load((await params).id);
  if (!shared) return { title: "Not found" };
  const first = shared.people.slice(0, 3).map((p) => p.name);
  const title = `A top 10 on Voter · ${shared.poolName}`;
  const description = `${first.join(", ")}… Who would make yours?`;
  const image = { url: `/api/og/top/${(await params).id}`, width: 1200, height: 630 };
  return {
    title,
    description,
    openGraph: { title, description, images: [image] },
    twitter: { card: "summary_large_image", images: [image.url] },
  };
}

/** A top 10 someone shared: the list as they saved it, and an invitation to make one's own. */
export default async function SharedTopPage({ params }: { params: Promise<{ id: string }> }) {
  const shared = await load((await params).id);
  if (!shared) notFound();

  return (
    <main className="flex w-full max-w-xl flex-1 flex-col items-center gap-5 px-4 py-6">
      <div className="text-center">
        <h1 className="text-2xl font-semibold">Someone's top 10</h1>
        <p className="text-sm text-(--text-muted)">
          {shared.poolName} ·{" "}
          {shared.createdAt.toLocaleDateString("en-GB", {
            day: "numeric",
            month: "long",
            year: "numeric",
          })}
        </p>
      </div>
      <YourTopList top={shared} />
      <div className="flex w-full flex-col items-center gap-2 rounded-card voter-card px-5 py-5 text-center">
        <p className="font-semibold">Who would make yours?</p>
        <p className="text-sm text-(--text-muted)">
          Pick the better looking of two, a few times, and get your own top 10.
        </p>
        <Link
          href="/"
          className="mt-1 rounded-full bg-(--primary) px-5 py-2 text-sm font-semibold text-(--primary-foreground)"
        >
          Start voting
        </Link>
      </div>
    </main>
  );
}

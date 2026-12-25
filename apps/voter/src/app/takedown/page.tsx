import { Photo } from "@/components/photo";
import { TakedownForm } from "@/components/takedown-form";
import { voterService } from "@/service";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function TakedownPage({
  searchParams,
}: {
  searchParams: Promise<{ person?: string; photo?: string }>;
}) {
  const { person, photo } = await searchParams;
  if (!person || !UUID.test(person)) notFound();
  const page = await voterService().getPerson(person);
  if (!page) notFound();
  const target = photo && UUID.test(photo) ? page.photos.find((p) => p.id === photo) : undefined;

  return (
    <main className="flex w-full max-w-xl flex-1 flex-col gap-4 px-4 py-6">
      <h1 className="text-xl font-semibold">Request removal</h1>
      <p className="text-sm text-(--text-subtle)">
        {target
          ? `You're asking for this photo of ${page.name} to be removed.`
          : `You're asking for ${page.name} to be removed from Voter.`}
      </p>
      {target && (
        <Photo
          width={500}
          src={target.url}
          alt={page.name}
          className="w-40 rounded-card object-cover"
        />
      )}
      <TakedownForm personId={page.personId} photoId={target?.id ?? null} />
    </main>
  );
}

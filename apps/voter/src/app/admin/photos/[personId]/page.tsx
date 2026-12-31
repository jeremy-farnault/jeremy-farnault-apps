import { PhotoPickerGrid } from "@/components/photo-picker-grid";
import { PickedPhotos } from "@/components/picked-photos";
import { isAdmin } from "@/lib/auth-guards";
import { voterService } from "@/service";
import { VoterError } from "@/service/errors";
import Link from "next/link";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";
// Searching the photo sites and keeping a photo both fetch from them.
export const maxDuration = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The photo picker for one person: their free photos from the photo sites, best first. Tap a photo to keep it, × to never see it again. */
export default async function PickPhotosPage({
  params,
}: {
  params: Promise<{ personId: string }>;
}) {
  if (!(await isAdmin())) notFound();
  const { personId } = await params;
  if (!UUID.test(personId)) notFound();
  const service = voterService();
  const page = await service.getPerson(personId);
  if (!page) notFound();
  let found: Awaited<ReturnType<typeof service.photoCandidates>>;
  try {
    found = await service.photoCandidates(personId);
  } catch (error) {
    if (error instanceof VoterError) notFound();
    throw error;
  }

  return (
    <main className="flex w-full max-w-3xl flex-1 flex-col gap-5 px-4 py-6">
      <Link href="/admin" className="text-sm text-(--text-muted) hover:underline">
        ← Admin
      </Link>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Photos of {page.name}</h1>
        <p className="text-sm text-(--text-muted)">
          {page.photos.length} live photo{page.photos.length === 1 ? "" : "s"}. Free licences only
          (CC BY, CC BY-SA, CC0, public domain), best first. Tap a photo to keep it, × to never see
          it again.
        </p>
      </header>
      <PickedPhotos personId={personId} photos={page.photos} />
      {found.failures.length > 0 && (
        <p className="rounded-control voter-well px-4 py-3 text-sm">
          {found.failures.join(" and ")} didn't answer (down or busy). Reload in a minute to try
          again.
        </p>
      )}
      {found.candidates.length === 0 && found.failures.length === 0 ? (
        <p className="py-10 text-center text-(--text-subtle)">
          No new freely licensed photos found.
        </p>
      ) : (
        <PhotoPickerGrid personId={personId} candidates={found.candidates} />
      )}
    </main>
  );
}

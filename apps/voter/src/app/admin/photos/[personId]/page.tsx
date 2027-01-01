import { PhotoManager } from "@/components/photo-manager";
import { isAdmin } from "@/lib/auth-guards";
import { voterService } from "@/service";
import Link from "next/link";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** One person's live photos, for the admin to add, replace or remove. */
export default async function PersonPhotosPage({
  params,
}: {
  params: Promise<{ personId: string }>;
}) {
  if (!(await isAdmin())) notFound();
  const { personId } = await params;
  if (!UUID.test(personId)) notFound();
  const page = await voterService().getPerson(personId);
  if (!page) notFound();

  return (
    <main className="flex w-full max-w-xl flex-1 flex-col gap-5 px-4 py-6">
      <Link href="/admin" className="text-sm text-(--text-muted) hover:underline">
        ← Admin
      </Link>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Photos of {page.name}</h1>
        <p className="text-sm text-(--text-muted)">
          {page.photos.length} live photo{page.photos.length === 1 ? "" : "s"}. New photos are
          cropped to the card's shape and go live at once.
        </p>
      </header>
      <PhotoManager personId={personId} name={page.name} photos={page.photos} />
    </main>
  );
}

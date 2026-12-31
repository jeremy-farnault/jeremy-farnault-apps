import { CopyPhotos } from "@/components/copy-photos";
import { CreatePoolForm } from "@/components/create-pool-form";
import { PendingPersonCard } from "@/components/pending-person-card";
import { ReportCard } from "@/components/report-card";
import { VoteWeightControl } from "@/components/vote-weight-control";
import { isAdmin } from "@/lib/auth-guards";
import { voterService } from "@/service";
import Link from "next/link";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";
// Copying photos fetches each one from Wikimedia; a run cut short keeps what it copied.
export const maxDuration = 60;

export default async function AdminPage() {
  if (!(await isAdmin())) notFound();
  const service = voterService();
  const [pending, reports, weight, uncopied, pendingPhotos, needingPhotos] = await Promise.all([
    service.pendingPeople(),
    service.openReports(),
    service.getAnonymousVoteWeight(),
    service.uncopiedPhotoCount(),
    service.pendingPhotos(),
    service.peopleNeedingPhotos(),
  ]);

  return (
    <main className="flex w-full max-w-xl flex-1 flex-col gap-6 px-4 py-6">
      <section className="flex flex-col gap-3">
        <h1 className="text-xl font-semibold">Reports and takedowns</h1>
        {reports.length === 0 ? (
          <p className="text-(--text-subtle)">Nothing reported.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {reports.map((r) => (
              <ReportCard key={r.reportId} report={r} />
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold">Suggested people</h2>
        {pending.length === 0 ? (
          <p className="text-(--text-subtle)">Nothing waiting.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {pending.map((p) => (
              <PendingPersonCard key={p.personId} person={p} />
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold">Photos</h2>
        <CopyPhotos uncopied={uncopied} pending={pendingPhotos} />
        <Link href="/admin/people" className="text-sm font-medium underline">
          Add famous people from Wikidata →
        </Link>
        <h3 className="mt-2 font-semibold">Need better photos</h3>
        {needingPhotos.length === 0 ? (
          <p className="text-sm text-(--text-subtle)">Everyone has enough of Voter's own photos.</p>
        ) : (
          <ul className="flex flex-col gap-1.5 text-sm">
            {needingPhotos.map((p) => (
              <li key={p.personId}>
                <Link
                  href={`/admin/photos/${p.personId}`}
                  className="flex items-center justify-between gap-3 rounded-control voter-card px-3 py-2 hover:underline"
                >
                  <span className="font-medium">{p.name}</span>
                  <span className="text-(--text-subtle)">
                    {p.livePhotos} photo{p.livePhotos === 1 ? "" : "s"}
                    {p.onlyOnWikimedia ? " · all on Wikimedia" : ""}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold">New pool</h2>
        <p className="text-sm text-(--text-subtle)">
          Everyone matching the rule joins; past votes between them are replayed into it.
        </p>
        <CreatePoolForm />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold">Brigading</h2>
        <VoteWeightControl weight={weight} />
      </section>
    </main>
  );
}

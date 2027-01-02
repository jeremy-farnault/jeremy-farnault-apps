import { BulkAdd } from "@/components/bulk-add";
import { FamousPeopleList } from "@/components/famous-people-list";
import { isAdmin } from "@/lib/auth-guards";
import { COUNTRIES, isCountry } from "@/lib/famous-filters";
import { JOB_GROUPS, isJobGroup } from "@/lib/job-groups";
import { voterService } from "@/service";
import { Button } from "@jf/ui";
import Link from "next/link";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";
// Wikidata takes up to half a minute to build a list.
export const maxDuration = 60;

const field = "rounded-control voter-well px-3 py-2 text-sm";

/** Famous people from Wikidata, by gender, occupation and country, to add to Voter. */
export default async function AddPeoplePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  if (!(await isAdmin())) notFound();
  const params = await searchParams;
  const gender = params.gender === "male" ? "male" : "female";
  const job = params.job && isJobGroup(params.job) ? params.job : null;
  const country = isCountry(params.country ?? "") ? params.country : undefined;

  let list: Awaited<ReturnType<ReturnType<typeof voterService>["famousPeople"]>> | null = null;
  let failed = false;
  if (job) {
    try {
      list = await voterService().famousPeople({ gender, job, country });
    } catch {
      failed = true;
    }
  }

  return (
    <main className="flex w-full max-w-xl flex-1 flex-col gap-5 px-4 py-6">
      <Link href="/admin" className="text-sm text-(--text-muted) hover:underline">
        ← Admin
      </Link>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Add people</h1>
        <p className="text-sm text-(--text-muted)">
          Living people born 1950 or later, best known first (how many Wikipedia languages cover
          them). People already in Voter, and minors, are left out. Each one added gets their
          Wikidata photo, live once copied.
        </p>
      </header>
      <BulkAdd />
      <h2 className="font-semibold">Or pick people</h2>
      <form className="flex flex-wrap items-end gap-2" action="/admin/people">
        <select name="gender" defaultValue={gender} className={field} aria-label="Gender">
          <option value="female">Women</option>
          <option value="male">Men</option>
        </select>
        <select name="job" defaultValue={job ?? "actor"} className={field} aria-label="Job">
          {JOB_GROUPS.map((g) => (
            <option key={g.slug} value={g.slug}>
              {g.label}
            </option>
          ))}
        </select>
        <select name="country" defaultValue={country ?? ""} className={field} aria-label="Country">
          <option value="">Anywhere</option>
          {COUNTRIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
        <Button type="submit">Show</Button>
      </form>
      {failed && (
        <p className="rounded-control voter-well px-4 py-3 text-sm">
          Wikidata didn't answer in time. Try again, or narrow the list with a country.
        </p>
      )}
      {list &&
        (list.length === 0 ? (
          <p className="py-10 text-center text-(--text-subtle)">Nobody new for these filters.</p>
        ) : (
          <FamousPeopleList people={list} />
        ))}
    </main>
  );
}

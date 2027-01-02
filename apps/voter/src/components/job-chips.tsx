import { type JobGroup, jobGroupLabel } from "@/lib/job-groups";
import Link from "next/link";

/**
 * The job groups as chips under the pools: a top of actors, singers, models… from the same
 * votes. Links, so a filtered top is in its URL and can be shared.
 */
export function JobChips({
  jobs,
  current,
  hrefFor,
}: {
  jobs: JobGroup[];
  current: JobGroup | null;
  hrefFor: (job: JobGroup | null) => string;
}) {
  if (jobs.length === 0) return null;
  const chip = (active: boolean) =>
    `shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
      active
        ? "bg-(--primary) text-(--primary-foreground)"
        : "voter-card text-(--text-subtle) hover:text-(--text)"
    }`;
  return (
    <nav
      aria-label="Job"
      className="-mx-4 flex max-w-[calc(100%+2rem)] gap-2 overflow-x-auto px-4 pb-1"
    >
      <Link
        href={hrefFor(null)}
        aria-current={current === null ? "page" : undefined}
        className={chip(current === null)}
      >
        Everyone
      </Link>
      {jobs.map((job) => (
        <Link
          key={job}
          href={hrefFor(job)}
          aria-current={job === current ? "page" : undefined}
          className={chip(job === current)}
        >
          {jobGroupLabel(job)}
        </Link>
      ))}
    </nav>
  );
}

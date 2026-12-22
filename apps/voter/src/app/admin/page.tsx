import { PendingPersonCard } from "@/components/pending-person-card";
import { isAdmin } from "@/lib/auth-guards";
import { voterService } from "@/service";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  if (!(await isAdmin())) notFound();
  const pending = await voterService().pendingPeople();

  return (
    <main className="flex w-full max-w-xl flex-1 flex-col gap-4 px-4 py-6">
      <h1 className="text-xl font-semibold">Suggested people</h1>
      {pending.length === 0 ? (
        <p className="text-(--text-subtle)">Nothing waiting.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {pending.map((p) => (
            <PendingPersonCard key={p.personId} person={p} />
          ))}
        </ul>
      )}
    </main>
  );
}

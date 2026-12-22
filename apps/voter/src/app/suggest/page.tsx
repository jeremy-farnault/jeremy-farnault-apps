import { NavTabs } from "@/components/nav-tabs";
import { SuggestSearch } from "@/components/suggest-search";
import { signedInUserId } from "@/lib/auth-guards";
import { voterService } from "@/service";
import { Button } from "@jf/ui";

export const dynamic = "force-dynamic";

const STATUS_LABEL = {
  pending: "Waiting for approval",
  approved: "Approved",
  rejected: "Rejected",
};

export default async function SuggestPage() {
  const userId = await signedInUserId();
  const authUrl = process.env.NEXT_PUBLIC_AUTH_URL ?? "http://localhost:3003";
  const voterUrl = process.env.NEXT_PUBLIC_VOTER_URL ?? "http://localhost:3021";

  return (
    <main className="flex w-full max-w-xl flex-1 flex-col items-center gap-4 px-4 py-6">
      <NavTabs />
      <p className="text-center text-sm text-(--text-subtle)">
        Someone missing? Suggest a public figure (adults only). Each suggestion is reviewed before
        they join the rankings.
      </p>
      {userId ? (
        <>
          <SuggestSearch />
          <Suggestions userId={userId} />
        </>
      ) : (
        <Button asChild>
          <a href={`${authUrl}/login?redirect=${encodeURIComponent(`${voterUrl}/suggest`)}`}>
            Sign in to suggest people
          </a>
        </Button>
      )}
    </main>
  );
}

async function Suggestions({ userId }: { userId: string }) {
  const suggestions = await voterService().suggestionsBy(userId);
  if (suggestions.length === 0) return null;
  return (
    <section className="flex w-full flex-col gap-2">
      <h2 className="font-semibold">Your suggestions</h2>
      <ul className="flex flex-col gap-1">
        {suggestions.map((s) => (
          <li key={s.personId} className="flex justify-between gap-3 text-sm">
            <span>{s.name}</span>
            <span className="text-(--text-subtle)">
              {STATUS_LABEL[s.status]}
              {s.rejectionReason ? `: ${s.rejectionReason}` : ""}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

"use client";

import { searchPeopleAction, suggestPersonAction } from "@/app/suggest/actions";
import type { SuggestionCandidate } from "@/service";
import { Button, SearchInput } from "@jf/ui";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

/** Search Wikidata by name and suggest someone for the admin to approve. */
export function SuggestSearch() {
  const router = useRouter();
  const [results, setResults] = useState<SuggestionCandidate[]>([]);
  const [isPending, startTransition] = useTransition();

  const search = async (query: string) => {
    setResults(query.trim().length < 2 ? [] : await searchPeopleAction(query));
  };

  const suggest = (candidate: SuggestionCandidate) =>
    startTransition(async () => {
      const result = await suggestPersonAction(candidate.wikidataId);
      if (result.ok) {
        toast.success(`${candidate.name} suggested`);
        setResults((rs) => rs.filter((r) => r.wikidataId !== candidate.wikidataId));
        router.refresh();
      } else {
        toast.error(result.message);
      }
    });

  return (
    <div className="flex w-full flex-col gap-3">
      <SearchInput onDebouncedChange={search} placeholder="Search a famous person" />
      <ul className="flex flex-col gap-2">
        {results.map((r) => (
          <li
            key={r.wikidataId}
            className="flex items-center justify-between gap-3 rounded-card bg-(--surface-200) px-4 py-3"
          >
            <div className="flex min-w-0 flex-col">
              <span className="font-medium">{r.name}</span>
              {r.description && (
                <span className="truncate text-sm text-(--text-subtle)">{r.description}</span>
              )}
            </div>
            {r.existingPersonId ? (
              <Button asChild variant="outline" size="sm">
                <Link href={`/people/${r.existingPersonId}`}>On Voter</Link>
              </Button>
            ) : (
              <Button size="sm" disabled={isPending} onClick={() => suggest(r)}>
                Suggest
              </Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

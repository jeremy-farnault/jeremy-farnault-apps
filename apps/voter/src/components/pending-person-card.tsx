"use client";

import { approvePersonAction, rejectPersonAction } from "@/app/admin/actions";
import type { PendingPerson } from "@/service";
import { Button, Checkbox, TextInput } from "@jf/ui";
import { useState, useTransition } from "react";
import { toast } from "sonner";

const list = (value: string) =>
  value
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);

/** One suggestion in the admin queue: check the data, correct it, approve or reject. */
export function PendingPersonCard({ person }: { person: PendingPerson }) {
  const [gender, setGender] = useState(person.gender ?? "");
  const [countries, setCountries] = useState(person.countries.join(", "));
  const [occupations, setOccupations] = useState(person.occupations.join(", "));
  const [birthDate, setBirthDate] = useState(person.birthDate ?? "");
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [reason, setReason] = useState("");
  const [isPending, startTransition] = useTransition();

  const run = (action: () => Promise<{ ok: boolean; message?: string }>, done: string) =>
    startTransition(async () => {
      const result = await action();
      if (result.ok) toast.success(done);
      else toast.error(result.message);
    });

  return (
    <li className="flex flex-col gap-3 rounded-card bg-(--surface-200) p-4">
      <div className="flex items-baseline justify-between gap-3">
        <a
          href={`https://www.wikidata.org/wiki/${person.wikidataId}`}
          target="_blank"
          rel="noreferrer"
          className="font-semibold hover:underline"
        >
          {person.name}
        </a>
        <span className="text-xs text-(--text-subtle)">Joins: {person.pools.join(", ")}</span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <TextInput value={gender} onChange={setGender} placeholder="Gender" />
        <TextInput
          value={birthDate}
          onChange={setBirthDate}
          placeholder="Birth date (YYYY-MM-DD)"
        />
        <TextInput value={countries} onChange={setCountries} placeholder="Countries" />
        <TextInput value={occupations} onChange={setOccupations} placeholder="Occupations" />
      </div>

      {person.needsAgeCheck && (
        <Checkbox
          checked={ageConfirmed}
          onChange={setAgeConfirmed}
          label="No birth date on Wikidata: I checked they're an adult"
        />
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          disabled={isPending}
          onClick={() =>
            run(
              () =>
                approvePersonAction(
                  person.personId,
                  {
                    gender: gender.trim().toLowerCase() || null,
                    countries: list(countries),
                    occupations: list(occupations),
                    birthDate: birthDate.trim() || null,
                  },
                  ageConfirmed
                ),
              `${person.name} approved`
            )
          }
        >
          Approve
        </Button>
        <TextInput
          value={reason}
          onChange={setReason}
          placeholder="Reason for rejecting"
          className="flex-1"
        />
        <Button
          size="sm"
          variant="outline"
          disabled={isPending || reason.trim() === ""}
          onClick={() =>
            run(() => rejectPersonAction(person.personId, reason.trim()), `${person.name} rejected`)
          }
        >
          Reject
        </Button>
      </div>
    </li>
  );
}

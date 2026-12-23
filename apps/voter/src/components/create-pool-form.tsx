"use client";

import { createPoolAction } from "@/app/admin/actions";
import type { PoolRule } from "@/service/pools";
import { Button, Switch, TextInput } from "@jf/ui";
import { useState, useTransition } from "react";
import { toast } from "sonner";

const list = (value: string) =>
  value
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);

/** Turns a filter into its own pool. Past votes between its members are replayed into it. */
export function CreatePoolForm() {
  const [slug, setSlug] = useState("");
  const [name, setName] = useState("");
  const [genders, setGenders] = useState("");
  const [countries, setCountries] = useState("");
  const [occupations, setOccupations] = useState("");
  const [living, setLiving] = useState(false);
  const [isPending, startTransition] = useTransition();

  const submit = () =>
    startTransition(async () => {
      const rule: PoolRule = {
        ...(list(genders).length > 0 && { genders: list(genders).map((g) => g.toLowerCase()) }),
        ...(list(countries).length > 0 && { countries: list(countries) }),
        ...(list(occupations).length > 0 && { occupations: list(occupations) }),
        ...(living && { living: true }),
      };
      const result = await createPoolAction({ slug: slug.trim(), name, rule });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(`${name} created`);
      setSlug("");
      setName("");
      setGenders("");
      setCountries("");
      setOccupations("");
      setLiving(false);
    });

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-2">
        <TextInput value={name} onChange={setName} placeholder="Name, e.g. Australia" />
        <TextInput value={slug} onChange={setSlug} placeholder="Slug, e.g. australia" />
        <TextInput value={genders} onChange={setGenders} placeholder="Genders (any)" />
        <TextInput value={countries} onChange={setCountries} placeholder="Countries (any)" />
        <TextInput value={occupations} onChange={setOccupations} placeholder="Occupations (any)" />
        <Switch checked={living} onCheckedChange={setLiving} label="Living only" />
      </div>
      <Button
        size="sm"
        className="self-start"
        disabled={isPending || !slug.trim() || !name.trim()}
        onClick={submit}
      >
        Create pool
      </Button>
    </div>
  );
}

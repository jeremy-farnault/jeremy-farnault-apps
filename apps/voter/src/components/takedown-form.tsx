"use client";

import { requestTakedownAction } from "@/app/takedown/actions";
import { Button, TextInput, Textarea } from "@jf/ui";
import { useState, useTransition } from "react";

/** Ask for a photo, or a whole person, to be removed. */
export function TakedownForm({
  personId,
  photoId,
}: {
  personId: string;
  photoId: string | null;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [details, setDetails] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [isPending, startTransition] = useTransition();

  if (sent) {
    return <p className="text-center">Thanks. We'll review your request and reply by email.</p>;
  }

  const submit = () =>
    startTransition(async () => {
      const result = await requestTakedownAction({ personId, photoId, name, email, details });
      if (result.ok) setSent(true);
      else setError(result.message);
    });

  return (
    <div className="flex w-full flex-col gap-2">
      <TextInput value={name} onChange={setName} placeholder="Your name" />
      <TextInput value={email} onChange={setEmail} placeholder="Your email" type="email" />
      <Textarea
        value={details}
        onChange={setDetails}
        placeholder="Who you are (the photographer, the person, their representative) and why"
      />
      {error && <p className="text-sm text-(--red-600)">{error}</p>}
      <Button disabled={isPending} onClick={submit} className="self-start">
        Send request
      </Button>
    </div>
  );
}

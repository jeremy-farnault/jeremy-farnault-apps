"use client";

import { setAnonymousVoteWeightAction } from "@/app/admin/actions";
import { Button } from "@jf/ui";
import { useTransition } from "react";
import { toast } from "sonner";

const STEPS = [1, 0.5, 0.25, 0];

/** How much new anonymous votes count: lowered when brigading shows up. */
export function VoteWeightControl({ weight }: { weight: number }) {
  const [isPending, startTransition] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span>Anonymous votes count</span>
      {STEPS.map((step) => (
        <Button
          key={step}
          size="sm"
          variant={step === weight ? "default" : "outline"}
          disabled={isPending}
          onClick={() =>
            startTransition(async () => {
              const result = await setAnonymousVoteWeightAction(step);
              if (!result.ok) toast.error(result.message);
            })
          }
        >
          {step * 100}%
        </Button>
      ))}
    </div>
  );
}

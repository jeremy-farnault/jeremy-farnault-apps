"use client";

import { setLivingOnlyAction } from "@/app/actions";
import { Switch } from "@jf/ui";
import { useRouter } from "next/navigation";

/** Only matchups between living people. Remembered on this device. */
export function LivingOnlyToggle({ checked }: { checked: boolean }) {
  const router = useRouter();
  return (
    <Switch
      label="Living people only"
      checked={checked}
      onCheckedChange={async (next) => {
        await setLivingOnlyAction(next);
        router.refresh();
      }}
    />
  );
}

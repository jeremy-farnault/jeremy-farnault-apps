"use client";

import { Switch } from "@jf/ui";

/** Only matchups between living people. The screen remembers the choice. */
export function LivingOnlyToggle({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return <Switch label="Living people only" checked={checked} onCheckedChange={onChange} />;
}

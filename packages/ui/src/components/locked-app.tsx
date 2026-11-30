"use client";

import { LockSimpleIcon } from "@phosphor-icons/react";
import { Button } from "./button";
import { Card } from "./card";

interface LockedAppProps {
  appName: string;
  /** Why the app is gated, from its entry in the app registry. */
  reason: string;
  /** Whether the viewer has already asked for access. */
  requested: boolean;
  /** Asks for access. Without it the button shows but can't be pressed. */
  onRequestAccess?: () => void | Promise<void>;
}

// What a gated app shows, inside its normal shell, to a viewer whose role is below its gate.
export function LockedApp({ appName, reason, requested, onRequestAccess }: LockedAppProps) {
  return (
    <div className="flex flex-1 items-center justify-center px-4 py-12">
      <Card className="flex max-w-md flex-col items-center gap-4 text-center">
        <LockSimpleIcon size={32} className="text-(--text-secondary)" aria-hidden />
        <h1 className="text-lg font-semibold text-(--text)">{appName} needs approval</h1>
        <p className="text-sm text-(--text-secondary)">
          {reason} To keep its costs in check, access is approved by hand.
        </p>
        <Button
          type="button"
          disabled={requested || !onRequestAccess}
          onClick={() => void onRequestAccess?.()}
        >
          {requested ? "Requested" : "Request access"}
        </Button>
      </Card>
    </div>
  );
}

"use client";

import { LockSimpleIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { Button } from "./button";
import { Card } from "./card";

interface LockedAppProps {
  appName: string;
  /** Why the app is gated, from its entry in the app registry. */
  reason: string;
  /** Whether the viewer has already asked for access. */
  requested: boolean;
  /** Asks for access (one request covers every app). Without it the button can't be pressed. */
  onRequestAccess?: () => Promise<void>;
}

// What a gated app shows, inside its normal shell, to a viewer whose role is below its gate.
export function LockedApp({ appName, reason, requested, onRequestAccess }: LockedAppProps) {
  const [state, setState] = useState<"idle" | "sending" | "requested" | "failed">(
    requested ? "requested" : "idle"
  );

  async function request() {
    if (!onRequestAccess) return;
    setState("sending");
    try {
      await onRequestAccess();
      setState("requested");
    } catch {
      setState("failed");
    }
  }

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
          disabled={!onRequestAccess || state === "sending" || state === "requested"}
          onClick={request}
        >
          {state === "requested" ? "Requested" : "Request access"}
        </Button>
        {state === "requested" && (
          <p className="text-sm text-(--text-secondary)">
            You'll be able to open {appName} once your access is approved.
          </p>
        )}
        {state === "failed" && (
          <p role="alert" className="text-sm text-(--text-secondary)">
            The request didn't go through. Try again in a moment.
          </p>
        )}
      </Card>
    </div>
  );
}

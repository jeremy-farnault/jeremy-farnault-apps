import type { AppAccess } from "@jf/auth/access";
import { requestAccess } from "@jf/auth/access-actions";
import { LockedApp } from "@jf/ui";

// The lock page for making and changing a portfolio. Viewing anyone's portfolio stays open.
export function ExposerLock({ access }: { access: Extract<AppAccess, { status: "locked" }> }) {
  return (
    <LockedApp
      appName="Exposer"
      reason={access.reason}
      requested={access.requested}
      onRequestAccess={requestAccess.bind(null, "exposer")}
    />
  );
}

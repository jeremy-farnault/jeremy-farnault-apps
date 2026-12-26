import { AuthGate } from "@/components/auth-gate";
import { LocalSync } from "@/components/local-sync";
import { NoterUserMenu, NoterViewer } from "@/components/noter-viewer";
import { OfflineBanner } from "@/components/offline-banner";
import { RemindersBell } from "@/components/reminders-bell";
import { UnsavedChanges } from "@/components/unsaved-changes";
import { StaticAppLayout } from "@jf/app-shell/static-layout";

// No server read anywhere under here: the pages prerender, and the service worker can serve
// them. Sign-in is checked in the browser (AuthGate); the data comes from the device's store.
export default function ProtectedLayout({ children }: { children: React.ReactNode }) {
  return (
    <NoterViewer>
      <StaticAppLayout
        appId="noter"
        startSlot={<RemindersBell />}
        rightSlot={
          <>
            <UnsavedChanges />
            <NoterUserMenu />
          </>
        }
      >
        <AuthGate>
          <LocalSync />
          <OfflineBanner />
          {children}
        </AuthGate>
      </StaticAppLayout>
    </NoterViewer>
  );
}

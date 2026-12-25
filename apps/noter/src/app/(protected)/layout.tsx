import { LocalSync } from "@/components/local-sync";
import { RemindersBell } from "@/components/reminders-bell";
import { StaticAppLayout } from "@jf/app-shell/static-layout";

// No server read anywhere under here: the pages prerender, and the service worker can serve
// them. The data comes from the device's store (Local First).
export default function ProtectedLayout({ children }: { children: React.ReactNode }) {
  return (
    <StaticAppLayout appId="noter" startSlot={<RemindersBell />}>
      <LocalSync />
      {children}
    </StaticAppLayout>
  );
}

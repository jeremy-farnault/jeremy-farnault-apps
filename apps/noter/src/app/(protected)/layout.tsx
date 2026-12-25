import { LocalSync } from "@/components/local-sync";
import { RemindersBell } from "@/components/reminders-bell";
import { ProtectedAppLayout } from "@jf/app-shell/protected-layout";

export default function ProtectedLayout({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedAppLayout appId="noter" startSlot={<RemindersBell />}>
      <LocalSync />
      {children}
    </ProtectedAppLayout>
  );
}

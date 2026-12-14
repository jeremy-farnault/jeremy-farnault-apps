import { PersonJump } from "@/components/person-jump";
import { TimeZoneProvider } from "@/lib/time-zone";
import { ProtectedAppLayout } from "@jf/app-shell/protected-layout";
import { getTimeZone } from "@jf/auth/settings";

export default async function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const timeZone = await getTimeZone();
  return (
    <ProtectedAppLayout appId="unifier" startSlot={<PersonJump />}>
      <TimeZoneProvider value={timeZone}>{children}</TimeZoneProvider>
    </ProtectedAppLayout>
  );
}

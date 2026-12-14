import { SidebarProvider } from "@/components/sidebar-provider";
import { SidebarShell } from "@/components/sidebar-shell";
import { listConversations } from "@/lib/queries";
import { ProtectedAppLayout } from "@jf/app-shell/protected-layout";
import { getAppAccess } from "@jf/auth";

export default async function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const { session, access } = await getAppAccess("aider");
  const conversations =
    session && access.status === "open" ? await listConversations(session.user.id) : [];

  return (
    <SidebarProvider initialConversations={conversations}>
      <ProtectedAppLayout appId="aider" fullHeight>
        <SidebarShell>{children}</SidebarShell>
      </ProtectedAppLayout>
    </SidebarProvider>
  );
}

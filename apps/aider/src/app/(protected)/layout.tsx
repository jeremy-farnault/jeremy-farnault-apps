import { SidebarProvider } from "@/components/sidebar-provider";
import { SidebarShell } from "@/components/sidebar-shell";
import { UserMenuConnected } from "@/components/user-menu-connected";
import { listConversations } from "@/lib/queries";
import { getAppAccess } from "@jf/auth";
import { requestAccess } from "@jf/auth/access-actions";
import { syncThemeCookie } from "@jf/auth/settings-actions";
import { AppShell, LockedApp, ThemeSync, TooltipProvider, ViewerRoleProvider } from "@jf/ui";
import { RobotIcon } from "@phosphor-icons/react/dist/ssr";

export default async function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const { session, role, access } = await getAppAccess("aider");
  const conversations =
    session && access.status === "open" ? await listConversations(session.user.id) : [];

  return (
    <SidebarProvider initialConversations={conversations}>
      <TooltipProvider>
        <ViewerRoleProvider role={role}>
          <AppShell
            appIcon={<RobotIcon className="text-(--text-on-strong-hue)" size={32} />}
            appName="Aider"
            currentAppId="aider"
            titleHref="/"
            background="/background.svg"
            rightSlot={<UserMenuConnected />}
            fullHeight
          >
            {access.status === "open" ? (
              <SidebarShell>
                <ThemeSync sync={syncThemeCookie} />
                {children}
              </SidebarShell>
            ) : (
              <>
                <ThemeSync sync={syncThemeCookie} />
                <LockedApp
                  appName="Aider"
                  reason={access.reason}
                  requested={access.requested}
                  onRequestAccess={requestAccess.bind(null, "aider")}
                />
              </>
            )}
          </AppShell>
        </ViewerRoleProvider>
      </TooltipProvider>
    </SidebarProvider>
  );
}

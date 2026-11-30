import { UserMenuConnected } from "@/components/user-menu-connected";
import { getAppAccess } from "@jf/auth";
import { requestAccess } from "@jf/auth/access-actions";
import { syncThemeCookie } from "@jf/auth/settings-actions";
import { AppShell, LockedApp, ThemeSync, TooltipProvider, ViewerRoleProvider } from "@jf/ui";
import { StackIcon } from "@phosphor-icons/react/dist/ssr";

export default async function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const { role, access } = await getAppAccess("journaler");
  return (
    <TooltipProvider>
      <ViewerRoleProvider role={role}>
        <AppShell
          appIcon={<StackIcon className="text-(--text-on-strong-hue)" size={32} />}
          appName="Journaler"
          currentAppId="journaler"
          titleHref="/"
          background="/background.svg"
          rightSlot={<UserMenuConnected />}
        >
          <ThemeSync sync={syncThemeCookie} />
          {access.status === "open" ? (
            children
          ) : (
            <LockedApp
              appName="Journaler"
              reason={access.reason}
              requested={access.requested}
              onRequestAccess={requestAccess.bind(null, "journaler")}
            />
          )}
        </AppShell>
      </ViewerRoleProvider>
    </TooltipProvider>
  );
}

import { UserMenuConnected } from "@/components/user-menu-connected";
import { getAppAccess } from "@jf/auth";
import { requestAccess } from "@jf/auth/access-actions";
import { syncThemeCookie } from "@jf/auth/settings-actions";
import { AppShell, LockedApp, ThemeSync, TooltipProvider, ViewerRoleProvider } from "@jf/ui";
import { RankingIcon } from "@phosphor-icons/react/dist/ssr";

export default async function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const { role, access } = await getAppAccess("classer");
  return (
    <TooltipProvider>
      <ViewerRoleProvider role={role}>
        <AppShell
          appIcon={<RankingIcon className="text-(--text-on-strong-hue)" size={32} />}
          appName="Classer"
          currentAppId="classer"
          titleHref="/"
          background="/background.svg"
          rightSlot={<UserMenuConnected />}
        >
          <ThemeSync sync={syncThemeCookie} />
          {access.status === "open" ? (
            children
          ) : (
            <LockedApp
              appName="Classer"
              reason={access.reason}
              requested={access.requested}
              onRequestAccess={requestAccess.bind(null, "classer")}
            />
          )}
        </AppShell>
      </ViewerRoleProvider>
    </TooltipProvider>
  );
}

import { UserMenuConnected } from "@/components/user-menu-connected";
import { getAppAccess } from "@jf/auth";
import { requestAccess } from "@jf/auth/access-actions";
import { syncThemeCookie } from "@jf/auth/settings-actions";
import { AppShell, LockedApp, ThemeSync, TooltipProvider, ViewerRoleProvider } from "@jf/ui";
import { MapPinIcon } from "@phosphor-icons/react/dist/ssr";

export default async function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const { role, access } = await getAppAccess("placer");
  return (
    <TooltipProvider>
      <ViewerRoleProvider role={role}>
        <AppShell
          appIcon={<MapPinIcon className="text-(--text-on-strong-hue)" size={32} />}
          appName="Placer"
          currentAppId="placer"
          titleHref="/"
          rightSlot={<UserMenuConnected />}
        >
          <ThemeSync sync={syncThemeCookie} />
          {access.status === "open" ? (
            children
          ) : (
            <LockedApp
              appName="Placer"
              reason={access.reason}
              requested={access.requested}
              onRequestAccess={requestAccess.bind(null, "placer")}
            />
          )}
        </AppShell>
      </ViewerRoleProvider>
    </TooltipProvider>
  );
}

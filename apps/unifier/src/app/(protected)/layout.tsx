import { PersonJump } from "@/components/person-jump";
import { UserMenuConnected } from "@/components/user-menu-connected";
import { getAppAccess } from "@jf/auth";
import { requestAccess } from "@jf/auth/access-actions";
import { syncThemeCookie } from "@jf/auth/settings-actions";
import { AppShell, LockedApp, ThemeSync, TooltipProvider, ViewerRoleProvider } from "@jf/ui";
import { AtomIcon } from "@phosphor-icons/react/dist/ssr";

export default async function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const { role, access } = await getAppAccess("unifier");
  return (
    <TooltipProvider>
      <ViewerRoleProvider role={role}>
        <AppShell
          appIcon={<AtomIcon className="text-(--text-on-strong-hue)" size={32} />}
          appName="Unifier"
          currentAppId="unifier"
          titleHref="/"
          background="/background.svg"
          startSlot={<PersonJump />}
          rightSlot={<UserMenuConnected />}
        >
          <ThemeSync sync={syncThemeCookie} />
          {access.status === "open" ? (
            children
          ) : (
            <LockedApp
              appName="Unifier"
              reason={access.reason}
              requested={access.requested}
              onRequestAccess={requestAccess.bind(null, "unifier")}
            />
          )}
        </AppShell>
      </ViewerRoleProvider>
    </TooltipProvider>
  );
}

import { PersonJump } from "@/components/person-jump";
import { UserMenuConnected } from "@/components/user-menu-connected";
import { getViewerRole } from "@jf/auth";
import { syncThemeCookie } from "@jf/auth/settings-actions";
import { AppShell, ThemeSync, TooltipProvider, ViewerRoleProvider } from "@jf/ui";
import { AtomIcon } from "@phosphor-icons/react/dist/ssr";

export default async function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const role = await getViewerRole();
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
          {children}
        </AppShell>
      </ViewerRoleProvider>
    </TooltipProvider>
  );
}

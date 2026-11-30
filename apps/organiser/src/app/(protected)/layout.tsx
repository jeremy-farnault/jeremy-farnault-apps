import { UserMenuConnected } from "@/components/user-menu-connected";
import { getViewerRole } from "@jf/auth";
import { syncThemeCookie } from "@jf/auth/settings-actions";
import { AppShell, ThemeSync, TooltipProvider, ViewerRoleProvider } from "@jf/ui";
import { KanbanIcon } from "@phosphor-icons/react/dist/ssr";

export default async function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const role = await getViewerRole();
  return (
    <TooltipProvider>
      <ViewerRoleProvider role={role}>
        <AppShell
          appIcon={<KanbanIcon className="text-(--text-on-strong-hue)" size={32} />}
          appName="Organiser"
          currentAppId="organiser"
          titleHref="/"
          background="/background.svg"
          rightSlot={<UserMenuConnected />}
          fullHeight
        >
          <ThemeSync sync={syncThemeCookie} />
          {children}
        </AppShell>
      </ViewerRoleProvider>
    </TooltipProvider>
  );
}

import { UserMenuConnected } from "@/components/user-menu-connected";
import { getViewerRole } from "@jf/auth";
import { syncThemeCookie } from "@jf/auth/settings-actions";
import { AppShell, ThemeSync, TooltipProvider, ViewerRoleProvider } from "@jf/ui";
import { BarcodeIcon } from "@phosphor-icons/react/dist/ssr";

export default async function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const role = await getViewerRole();
  return (
    <TooltipProvider>
      <ViewerRoleProvider role={role}>
        <AppShell
          appIcon={<BarcodeIcon className="text-(--text-on-strong-hue)" size={32} />}
          appName="Scanner"
          currentAppId="scanner"
          titleHref="/"
          background="/background.svg"
          rightSlot={<UserMenuConnected />}
        >
          <ThemeSync sync={syncThemeCookie} />
          {children}
        </AppShell>
      </ViewerRoleProvider>
    </TooltipProvider>
  );
}

import "@jf/ui/globals.css";
import "./globals.css";
import { HeaderAuth } from "@/components/header-auth";
import { appMetadata, appViewport } from "@jf/app-shell/metadata";
import { AppRoot } from "@jf/app-shell/root";
import { getViewerRole } from "@jf/auth";
import { syncThemeCookie } from "@jf/auth/settings-actions";
import { AppShell, ThemeSync, ViewerRoleProvider } from "@jf/ui";
import { HandSwipeRightIcon } from "@phosphor-icons/react/dist/ssr";

export const metadata = appMetadata({
  name: "Voter",
  description: "Swipe to rank famous people, with everyone else",
});

export const viewport = appViewport("#5a8b7a");

// Voter isn't in the app registry: it's headed for its own domain, so it stays out of the
// other apps' switcher and Indexer. No currentAppId for the same reason.
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const role = await getViewerRole();
  return (
    <AppRoot>
      <ViewerRoleProvider role={role}>
        <AppShell
          appIcon={
            <HandSwipeRightIcon className="text-(--text-on-strong-hue)" size={26} weight="bold" />
          }
          appName="Voter"
          titleHref="/"
          rightSlot={<HeaderAuth />}
        >
          {children}
        </AppShell>
      </ViewerRoleProvider>
      <ThemeSync sync={syncThemeCookie} />
    </AppRoot>
  );
}

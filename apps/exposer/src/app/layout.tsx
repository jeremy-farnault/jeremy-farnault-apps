import "@jf/ui/globals.css";
import "./globals.css";
import { HeaderAuth } from "@/components/header-auth";
import { appMetadata, appViewport } from "@jf/app-shell/metadata";
import { AppRoot } from "@jf/app-shell/root";
import { getViewerRole } from "@jf/auth";
import { syncThemeCookie } from "@jf/auth/settings-actions";
import { AppShell, ThemeSync, ViewerRoleProvider } from "@jf/ui";
import { ApertureIcon } from "@phosphor-icons/react/dist/ssr";

export const metadata = appMetadata({
  name: "Exposer",
  description: "A public-by-link photo portfolio",
});

export const viewport = appViewport("#82499c");

export default async function RootLayout({
  children,
  modal,
}: {
  children: React.ReactNode;
  modal: React.ReactNode;
}) {
  const role = await getViewerRole();
  return (
    <AppRoot>
      <ViewerRoleProvider role={role}>
        <AppShell
          appIcon={<ApertureIcon className="text-(--text-on-strong-hue)" size={26} weight="bold" />}
          appName="Exposer"
          currentAppId="exposer"
          titleHref="/"
          background="/background.svg"
          rightSlot={<HeaderAuth />}
        >
          {children}
          {modal}
        </AppShell>
      </ViewerRoleProvider>
      <ThemeSync sync={syncThemeCookie} />
    </AppRoot>
  );
}

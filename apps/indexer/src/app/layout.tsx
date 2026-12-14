import "@jf/ui/globals.css";
import "./globals.css";
import { HeaderAuth } from "@/components/header-auth";
import { SessionRoleProvider } from "@/components/session-role-provider";
import { appMetadata, appViewport } from "@jf/app-shell/metadata";
import { AppRoot } from "@jf/app-shell/root";
import { syncThemeCookie } from "@jf/auth/settings-actions";
import { AppShell, ThemeSync } from "@jf/ui";
import { InfinityIcon } from "@phosphor-icons/react/dist/ssr";

export const metadata = appMetadata({
  name: "Indexer",
  description: "One place for all your apps",
});

export const viewport = appViewport("#d3d8d9");

export default function RootLayout({
  children,
  modal,
}: {
  children: React.ReactNode;
  modal: React.ReactNode;
}) {
  return (
    <AppRoot>
      <SessionRoleProvider>
        <AppShell
          appIcon={<InfinityIcon className="text-(--text)" size={26} weight="bold" />}
          appName="Indexer"
          background="/background.svg"
          rightSlot={<HeaderAuth />}
          footer="indexer"
        >
          <ThemeSync sync={syncThemeCookie} />
          {children}
          {modal}
        </AppShell>
      </SessionRoleProvider>
    </AppRoot>
  );
}

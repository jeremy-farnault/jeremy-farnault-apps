import { syncThemeCookie } from "@jf/auth/settings-actions";
import { AppShell, ThemeSync, TooltipProvider } from "@jf/ui";
import type { ReactNode } from "react";
import { appById } from "./protected-layout";
import { SessionRoleProvider } from "./session-role";
import { UserMenuConnected } from "./user-menu";

interface StaticAppLayoutProps {
  appId: string;
  children: ReactNode;
  startSlot?: ReactNode;
  background?: string | null;
}

/**
 * `ProtectedAppLayout` without any server read, so the app's pages can be prerendered and
 * served from the service worker (Noter's Local First). The viewer's role comes from the
 * browser's session; signing in is the app's own job (client side). Only for apps without a
 * gate: the lock page needs the session on the server.
 */
export function StaticAppLayout({
  appId,
  children,
  startSlot,
  background = "/background.svg",
}: StaticAppLayoutProps) {
  const app = appById(appId);
  if (app.gate) throw new Error(`${app.name} has a gate: use ProtectedAppLayout`);
  const Icon = app.icon;
  return (
    <TooltipProvider>
      <SessionRoleProvider>
        <AppShell
          appIcon={<Icon className="text-(--text-on-strong-hue)" size={32} />}
          appName={app.name}
          currentAppId={appId}
          titleHref="/"
          {...(background ? { background } : {})}
          {...(startSlot ? { startSlot } : {})}
          rightSlot={<UserMenuConnected />}
        >
          <ThemeSync sync={syncThemeCookie} />
          {children}
        </AppShell>
      </SessionRoleProvider>
    </TooltipProvider>
  );
}

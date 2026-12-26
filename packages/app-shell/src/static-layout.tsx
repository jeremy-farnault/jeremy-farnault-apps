import { syncThemeCookie } from "@jf/auth/settings-actions";
import { AppShell, ThemeSync, TooltipProvider } from "@jf/ui";
import type { ReactNode } from "react";
import { appById } from "./protected-layout";

interface StaticAppLayoutProps {
  appId: string;
  children: ReactNode;
  startSlot?: ReactNode;
  /** The user menu: the app holds the session, so it draws the menu (`UserMenuFor`). */
  rightSlot: ReactNode;
  background?: string | null;
}

/**
 * `ProtectedAppLayout` without any server read, so the app's pages can be prerendered and
 * served from the service worker (Noter's Local First). The app holds the session in the
 * browser: it signs in (client side), draws the user menu (`rightSlot`), and wraps this layout
 * in a `ViewerRoleProvider` for the switcher's locks. Only for apps without a gate: the lock
 * page needs the session on the server.
 */
export function StaticAppLayout({
  appId,
  children,
  startSlot,
  rightSlot,
  background = "/background.svg",
}: StaticAppLayoutProps) {
  const app = appById(appId);
  if (app.gate) throw new Error(`${app.name} has a gate: use ProtectedAppLayout`);
  const Icon = app.icon;
  return (
    <TooltipProvider>
      <AppShell
        appIcon={<Icon className="text-(--text-on-strong-hue)" size={32} />}
        appName={app.name}
        currentAppId={appId}
        titleHref="/"
        {...(background ? { background } : {})}
        {...(startSlot ? { startSlot } : {})}
        rightSlot={rightSlot}
      >
        <ThemeSync sync={syncThemeCookie} />
        {children}
      </AppShell>
    </TooltipProvider>
  );
}

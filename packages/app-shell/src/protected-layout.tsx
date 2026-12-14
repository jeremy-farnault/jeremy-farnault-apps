import { getAppAccess } from "@jf/auth";
import { requestAccess } from "@jf/auth/access-actions";
import { syncThemeCookie } from "@jf/auth/settings-actions";
import { AppShell, LockedApp, ThemeSync, TooltipProvider, ViewerRoleProvider } from "@jf/ui";
import { apps } from "@jf/ui/config/apps";
import type { ReactNode } from "react";
import { UserMenuConnected } from "./user-menu";

/** An app from the registry (`@jf/ui/config/apps`), or a build-time mistake. */
export function appById(appId: string) {
  const app = apps.find((candidate) => candidate.id === appId);
  if (!app) throw new Error(`Unknown app "${appId}": add it to @jf/ui/config/apps`);
  return app;
}

interface ProtectedAppLayoutProps {
  appId: string;
  children: ReactNode;
  /** Header controls next to the title, e.g. Noter's reminders bell. */
  startSlot?: ReactNode;
  /** Pin the shell to the viewport, for apps whose regions scroll on their own. */
  fullHeight?: boolean;
  /** The app's background scene; null for none. */
  background?: string | null;
}

/**
 * Every app's signed-in frame: the header (icon and name from the app registry, the app
 * switcher, the user menu), the theme sync, and the gate. When the viewer's role doesn't reach
 * the app's gate, the lock page shows instead of `children`, which then never render.
 */
export async function ProtectedAppLayout({
  appId,
  children,
  startSlot,
  fullHeight,
  background = "/background.svg",
}: ProtectedAppLayoutProps) {
  const app = appById(appId);
  const { role, access } = await getAppAccess(appId);
  const Icon = app.icon;
  return (
    <TooltipProvider>
      <ViewerRoleProvider role={role}>
        <AppShell
          appIcon={<Icon className="text-(--text-on-strong-hue)" size={32} />}
          appName={app.name}
          currentAppId={appId}
          titleHref="/"
          {...(background ? { background } : {})}
          {...(startSlot ? { startSlot } : {})}
          {...(fullHeight ? { fullHeight } : {})}
          rightSlot={<UserMenuConnected />}
        >
          <ThemeSync sync={syncThemeCookie} />
          {access.status === "open" ? (
            children
          ) : (
            <LockedApp
              appName={app.name}
              reason={access.reason}
              requested={access.requested}
              onRequestAccess={requestAccess.bind(null, appId)}
            />
          )}
        </AppShell>
      </ViewerRoleProvider>
    </TooltipProvider>
  );
}

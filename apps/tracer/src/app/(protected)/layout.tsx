import { UserMenuConnected } from "@/components/user-menu-connected";
import { getAppAccess } from "@jf/auth";
import { requestAccess } from "@jf/auth/access-actions";
import { syncThemeCookie } from "@jf/auth/settings-actions";
import {
  AppSwitcher,
  LockedApp,
  ThemeSync,
  Tooltip,
  TooltipProvider,
  ViewerRoleProvider,
} from "@jf/ui";
import { MapTrifoldIcon } from "@phosphor-icons/react/dist/ssr";

export default async function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const { role, access } = await getAppAccess("tracer");
  return (
    <TooltipProvider>
      <div className="relative w-full h-screen overflow-hidden">
        <header className="absolute top-0 left-0 right-0 z-[4000] flex h-14 items-center justify-between px-4 pt-3">
          <div className="flex items-center gap-2">
            <a
              href="/"
              className="flex items-center gap-2 text-l font-semibold text-(--primary-foreground) hover:opacity-80 transition-opacity bg-(--primary) px-4 py-1 rounded-xl"
            >
              <MapTrifoldIcon size={32} />
              Tracer
            </a>
            <Tooltip
              side="bottom"
              content="Tracer is a work in progress: expect rough edges and missing pieces. Your progress is saved in this browser only."
            >
              <span className="rounded-lg bg-(--hud-glass)/90 px-2.5 py-1 text-xs font-medium text-(--hud-text) backdrop-blur-sm border border-(--hud-glass-strong)">
                Early build
              </span>
            </Tooltip>
          </div>
          <div className="flex items-center gap-2">
            <ViewerRoleProvider role={role}>
              <AppSwitcher currentAppId="tracer" />
            </ViewerRoleProvider>
            <UserMenuConnected />
          </div>
        </header>
        <ThemeSync sync={syncThemeCookie} />
        {access.status === "open" ? (
          children
        ) : (
          // The game page (and its map) never mounts behind the lock, so no map loads.
          <div className="flex h-full pt-14">
            <LockedApp
              appName="Tracer"
              reason={access.reason}
              requested={access.requested}
              onRequestAccess={requestAccess.bind(null, "tracer")}
            />
          </div>
        )}
      </div>
    </TooltipProvider>
  );
}

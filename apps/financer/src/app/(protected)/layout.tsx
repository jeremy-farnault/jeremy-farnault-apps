import { CurrencySelector } from "@/components/currency-selector";
import { UserMenuConnected } from "@/components/user-menu-connected";
import { getHomeCurrency } from "@/lib/queries";
import { auth, getViewerRole } from "@jf/auth";
import { syncThemeCookie } from "@jf/auth/settings-actions";
import { AppShell, ThemeSync, TooltipProvider, ViewerRoleProvider } from "@jf/ui";
import { CoinsIcon } from "@phosphor-icons/react/dist/ssr";
import { headers } from "next/headers";

export default async function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const role = await getViewerRole();
  const session = await auth.api.getSession({ headers: await headers() });
  const userId = session?.user.id ?? "";
  const homeCurrency = await getHomeCurrency(userId);

  return (
    <TooltipProvider>
      <ViewerRoleProvider role={role}>
        <AppShell
          appIcon={<CoinsIcon className="text-(--text-on-strong-hue)" size={32} />}
          appName="Financer"
          currentAppId="financer"
          titleHref="/"
          background="/background.svg"
          startSlot={<CurrencySelector homeCurrency={homeCurrency} />}
          rightSlot={<UserMenuConnected />}
        >
          <ThemeSync sync={syncThemeCookie} />
          {children}
        </AppShell>
      </ViewerRoleProvider>
    </TooltipProvider>
  );
}

"use client";

import { signOut, useSession } from "@jf/auth/client";
import { getHomeCurrencySetting, setHomeCurrency, setTheme } from "@jf/auth/settings-actions";
import { UserMenu } from "@jf/ui";
import { clearLocalData } from "./local-data";

/** The header's user menu, wired to the session and the shared settings. */
export function UserMenuConnected() {
  const { data: session } = useSession();
  return <UserMenuFor user={session?.user} />;
}

export type MenuUser = {
  email?: string | null | undefined;
  name?: string | null | undefined;
  image?: string | null | undefined;
};

/**
 * The user menu for a user the app already holds (Noter's offline session snapshot), without
 * reading the session itself.
 */
export function UserMenuFor({ user }: { user: MenuUser | null | undefined }) {
  if (!user?.email) return null;

  async function handleLogout() {
    await clearLocalData();
    await signOut();
    const authUrl = process.env.NEXT_PUBLIC_AUTH_URL ?? "http://localhost:3003";
    window.location.href = `${authUrl}/login`;
  }

  return (
    <UserMenu
      email={user.email}
      {...(user.name ? { name: user.name } : {})}
      {...(user.image ? { image: user.image } : {})}
      onLogout={handleLogout}
      onThemeChange={setTheme}
      loadHomeCurrency={getHomeCurrencySetting}
      onHomeCurrencyChange={setHomeCurrency}
    />
  );
}

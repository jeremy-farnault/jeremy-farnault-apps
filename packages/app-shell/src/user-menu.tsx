"use client";

import { signOut, useSession } from "@jf/auth/client";
import { passwordHref } from "@jf/auth/password-link";
import { getHomeCurrencySetting, setHomeCurrency, setTheme } from "@jf/auth/settings-actions";
import { UserMenu } from "@jf/ui";
import { clearLocalData } from "./local-data";

const AUTH_URL = process.env.NEXT_PUBLIC_AUTH_URL ?? "http://localhost:3003";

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
 * What happens to the device's data at sign-out: deleted (the default), kept (changes still
 * waiting to be sent, which the user chose to keep for their next sign-in), or no sign-out.
 */
export type BeforeLogout = () => Promise<"clear" | "keep" | "cancel">;

/**
 * The user menu for a user the app already holds (Noter's offline session snapshot), without
 * reading the session itself. `beforeLogout` lets the app ask first (Noter's unsent changes).
 */
export function UserMenuFor({
  user,
  beforeLogout,
}: {
  user: MenuUser | null | undefined;
  beforeLogout?: BeforeLogout;
}) {
  if (!user?.email) return null;

  async function handleLogout() {
    const local = beforeLogout ? await beforeLogout() : "clear";
    if (local === "cancel") return;
    if (local === "clear") await clearLocalData();
    await signOut();
    window.location.href = `${AUTH_URL}/login`;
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
      loadPasswordHref={passwordHref}
    />
  );
}

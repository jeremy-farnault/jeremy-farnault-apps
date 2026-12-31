"use client";

import { signOut, useSession, useSessionRole } from "@jf/auth/client";
import { passwordHref } from "@jf/auth/password-link";
import { getHomeCurrencySetting, setHomeCurrency, setTheme } from "@jf/auth/settings-actions";
import { Button, UserMenu } from "@jf/ui";
import { ShieldCheckIcon } from "@phosphor-icons/react";
import Link from "next/link";

const AUTH_URL = process.env.NEXT_PUBLIC_AUTH_URL ?? "http://localhost:3003";
const VOTER_URL = process.env.NEXT_PUBLIC_VOTER_URL ?? "http://localhost:3021";

/** Sign-in button for anonymous voters, the shared user menu once signed in. */
export function HeaderAuth() {
  const { data: session, isPending } = useSession();
  const role = useSessionRole();

  // Avoid flashing "Sign in" before the session resolves.
  if (isPending) {
    return <div className="h-10 w-10" aria-hidden />;
  }

  if (session?.user?.email) {
    async function handleLogout() {
      await signOut();
      window.location.href = VOTER_URL;
    }

    return (
      <div className="flex items-center gap-1">
        {/* The way into the admin page from the installed app, which has no address bar.
            A hint only: the admin pages check the role on the server. */}
        {role === "admin" && (
          <Link
            href="/admin"
            aria-label="Admin"
            title="Admin"
            className="flex size-10 items-center justify-center rounded-full text-(--text-muted) hover:bg-(--surface-sunken) hover:text-(--text)"
          >
            <ShieldCheckIcon size={22} />
          </Link>
        )}
        <UserMenu
          email={session.user.email}
          name={session.user.name ?? undefined}
          {...(session.user.image ? { image: session.user.image } : {})}
          onLogout={handleLogout}
          onThemeChange={setTheme}
          loadHomeCurrency={getHomeCurrencySetting}
          onHomeCurrencyChange={setHomeCurrency}
          loadPasswordHref={passwordHref}
        />
      </div>
    );
  }

  const loginHref = `${AUTH_URL}/login?redirect=${encodeURIComponent(VOTER_URL)}`;

  return (
    <Button asChild size="sm">
      <a href={loginHref}>Sign in</a>
    </Button>
  );
}

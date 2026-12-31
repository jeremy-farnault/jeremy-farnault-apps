"use client";

import { sessionHasPassword } from "./password-actions";

const AUTH_URL = process.env.NEXT_PUBLIC_AUTH_URL ?? "http://localhost:3003";

/**
 * The user menu's Change password link: the auth app's page, with this page to come back to.
 * Null for an account without a password (Google only), so the menu shows no row; offline
 * (Noter), the check fails and the row stays hidden too.
 */
export async function passwordHref(): Promise<string | null> {
  if (!(await sessionHasPassword())) return null;
  // This package is typed without the DOM: the page's URL, read through globalThis.
  const here = (globalThis as { location?: { href: string } }).location?.href ?? "";
  return `${AUTH_URL}/account/password?from=${encodeURIComponent(here)}`;
}

import { apps } from "@jf/ui/config/apps";

/** The shared root domain: every app lives on it or one of its subdomains. */
const APP_HOST = /^([a-z0-9-]+\.)*jeremyfarnault\.com$/;
const LOCAL_HOST = /^(localhost|127\.0\.0\.1)$/;

/**
 * Whether a URL belongs to one of the apps: https on the root domain or a subdomain, or
 * localhost outside production. The one definition behind the sign-in redirect, Better Auth's
 * trusted origins and the auth app's CORS.
 */
export function isAppUrl(url: URL): boolean {
  if (url.username || url.password) return false;
  if (url.protocol === "https:" && APP_HOST.test(url.hostname)) return true;
  return (
    process.env.NODE_ENV !== "production" &&
    (url.protocol === "http:" || url.protocol === "https:") &&
    LOCAL_HOST.test(url.hostname)
  );
}

/**
 * Origins trusted by name: `TRUSTED_ORIGINS` (comma-separated) and the apps' registry URLs, for
 * any host outside the root domain.
 */
export function extraOrigins(): string[] {
  const fromEnv = (process.env.TRUSTED_ORIGINS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const fromRegistry = [
    ...apps.map((app) => app.href),
    process.env.NEXT_PUBLIC_INDEXER_URL ?? "",
  ].flatMap((href) => {
    try {
      return [new URL(href).origin];
    } catch {
      return [];
    }
  });
  return [...new Set([...fromEnv, ...fromRegistry])];
}

/** Whether a request's `Origin` header is one of the apps (for the auth app's CORS). */
export function isTrustedOrigin(origin: string | null): origin is string {
  if (!origin) return false;
  if (extraOrigins().includes(origin)) return true;
  try {
    const url = new URL(origin);
    return url.origin === origin && isAppUrl(url);
  } catch {
    return false;
  }
}

/** `isAppUrl` as Better Auth `trustedOrigins` patterns, plus `TRUSTED_ORIGINS`. */
export function trustedOriginPatterns(): string[] {
  const local =
    process.env.NODE_ENV !== "production"
      ? ["http://localhost:*", "http://127.0.0.1:*", "https://localhost:*"]
      : [];
  return [
    "https://jeremyfarnault.com",
    "https://*.jeremyfarnault.com",
    ...local,
    ...extraOrigins(),
  ];
}

/** The shared root domain: every app lives on it or one of its subdomains. */
const APP_HOST = /^([a-z0-9-]+\.)*jeremyfarnault\.com$/;
const LOCAL_HOST = /^(localhost|127\.0\.0\.1)$/;

/**
 * Where to send the user after sign-in: `redirect` when it's one of the apps, `fallback`
 * otherwise. Accepts a path on the auth app itself, an https URL on the root domain or a
 * subdomain, and localhost outside production. Anything else (`javascript:`, another site,
 * a protocol-relative `//host`) is refused, so `?redirect=` can't run script on the auth
 * origin or send a fresh session off-site.
 */
export function safeRedirect(redirect: string | null | undefined, fallback = "/"): string {
  if (!redirect) return fallback;
  if (redirect.startsWith("/") && !redirect.startsWith("//") && !redirect.startsWith("/\\")) {
    return redirect;
  }
  let url: URL;
  try {
    url = new URL(redirect);
  } catch {
    return fallback;
  }
  if (url.username || url.password) return fallback;
  if (url.protocol === "https:" && APP_HOST.test(url.hostname)) return url.href;
  if (
    process.env.NODE_ENV !== "production" &&
    (url.protocol === "http:" || url.protocol === "https:") &&
    LOCAL_HOST.test(url.hostname)
  ) {
    return url.href;
  }
  return fallback;
}

import { isAppUrl } from "./origins";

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
  if (isAppUrl(url)) return url.href;
  return fallback;
}

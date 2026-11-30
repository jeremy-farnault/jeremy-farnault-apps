import { appAccess } from "@jf/auth/access";
import { isDemoEmail } from "@jf/demo/identity";

/**
 * The daily check's recipients without the demo user. Its wishlist exists for Indexer's
 * screenshots: checking it every morning would hit the stores for nothing, and its email
 * address can't receive the digest.
 */
export function withoutDemoUser<T extends { email: string }>(recipients: T[]): T[] {
  return recipients.filter((recipient) => !isDemoEmail(recipient.email));
}

/**
 * The daily check's recipients who can use Scanner. Users below its gate get neither the
 * checks nor the digest, so nobody unapproved adds to the stores' load.
 */
export function withScannerAccess<T extends { role: string }>(recipients: T[]): T[] {
  return recipients.filter(
    ({ role }) => appAccess({ user: { role } }, "scanner").status === "open"
  );
}

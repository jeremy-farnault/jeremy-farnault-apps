import type { Store } from "./types";

/**
 * The stores that can look a product up by name. Web shops can't: there's no common search.
 * In its own module so client components can import it without the reader, which pulls in
 * `@jf/db` (and with it the database driver).
 */
export const SEARCHABLE_STORES: readonly Store[] = ["ps-store", "steam"];

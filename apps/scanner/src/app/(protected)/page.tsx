import { WishlistClient } from "@/components/wishlist-client";
import { getWishlist } from "@/lib/queries";
import { parseSort } from "@/lib/summary";
import { requireUserId } from "@jf/auth";
import { getUserSettings } from "@jf/auth/settings";
import { getExchangeRates } from "@jf/db";

type Props = { searchParams: Promise<{ sort?: string }> };

export default async function WishlistPage({ searchParams }: Props) {
  const userId = await requireUserId("scanner");
  const sort = parseSort((await searchParams).sort);

  const [items, rates, settings] = await Promise.all([
    getWishlist(userId),
    getExchangeRates(),
    getUserSettings(userId),
  ]);

  // Summarised on the client, so a row can be recomputed as soon as its check comes back.
  return (
    <WishlistClient items={items} rates={rates} homeCurrency={settings.homeCurrency} sort={sort} />
  );
}

"use client";

import { AddItemModal } from "@/components/add-item-modal";
import { DiscoveryPanel } from "@/components/discovery-panel";
import { DeleteItemModal } from "@/components/item-detail/delete-item-modal";
import { IconButton } from "@/components/item-detail/icon-button";
import { ImageModal } from "@/components/item-detail/image-modal";
import { LinkCard } from "@/components/item-detail/link-card";
import { MarkBoughtModal } from "@/components/item-detail/mark-bought-modal";
import { RenameModal } from "@/components/item-detail/rename-modal";
import { ItemImage } from "@/components/item-image";
import {
  deleteItemAction,
  markBoughtAction,
  moveToWishlistAction,
  presignImageUploadAction,
  removeLinkAction,
  renameItemAction,
  setItemImageAction,
} from "@/lib/actions";
import { formatPrice, formatShortDate, storeLabel } from "@/lib/format";
import { uploadItemImage } from "@/lib/item-image";
import type { ItemDetail } from "@/lib/queries";
import { searchTargets, summarizeItem } from "@/lib/summary";
import { useOnline } from "@/lib/use-online";
import { Button, ConfirmDialog, FloatingCTA } from "@jf/ui";
import {
  ArrowLeftIcon,
  MagnifyingGlassIcon,
  PencilSimpleIcon,
  PlusIcon,
  ShoppingBagIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";

type Props = {
  item: ItemDetail;
  rates: Record<string, number>;
  homeCurrency: string;
  /** Every store and region the user has links in. */
  userStores: { store: string; region: string | null }[];
  /** Open the search in other stores straight away (after adding a new item). */
  discover: boolean;
};

type DetailLink = ItemDetail["links"][number];

export function ItemDetailClient({ item, rates, homeCurrency, userStores, discover }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const summary = summarizeItem(item, rates, homeCurrency);
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [removing, setRemoving] = useState<DetailLink | null>(null);
  const [changingImage, setChangingImage] = useState(false);
  const [buying, setBuying] = useState(false);
  const online = useOnline();
  const [discovering, setDiscovering] = useState(discover && !item.bought);

  // The flag has done its job once the panel is open; a reload shouldn't reopen it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only on arrival.
  useEffect(() => {
    if (discover) router.replace(pathname, { scroll: false });
  }, []);

  const { offered, others } = searchTargets(item.links, userStores);

  const linkSummaries = new Map(summary.links.map((l) => [l.id, l]));

  return (
    <main className="flex w-full max-w-3xl flex-1 flex-col gap-5 px-4 pb-32 pt-4">
      <Link
        href="/"
        className="flex items-center gap-1.5 self-start text-sm text-(--text-secondary) transition-colors hover:text-(--text)"
      >
        <ArrowLeftIcon size={16} /> Wishlist
      </Link>

      <header className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => setChangingImage(true)}
          aria-label={item.imageUrl ? "Change image" : "Add an image"}
          className="rounded-xl transition-opacity hover:opacity-80"
        >
          <ItemImage url={item.imageUrl} size="lg" />
        </button>
        <h1 className="min-w-0 flex-1 break-words text-2xl font-semibold text-(--text)">
          {item.name}
        </h1>
        <IconButton label={`Rename ${item.name}`} onClick={() => setRenaming(true)}>
          <PencilSimpleIcon size={16} />
        </IconButton>
        <IconButton label={`Delete ${item.name}`} onClick={() => setDeleting(true)}>
          <TrashIcon size={16} />
        </IconButton>
      </header>

      {item.bought ? (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-(--surface-sunken) px-4 py-3">
          <p className="text-sm text-(--text)">
            Bought for{" "}
            <span className="font-semibold">
              {formatPrice(item.bought.price, item.bought.currency)}
            </span>{" "}
            at {item.bought.store}, {formatShortDate(item.bought.at)}
          </p>
          <Button
            variant="outline"
            onClick={() =>
              void moveToWishlistAction({ itemId: item.id }).then(
                () => router.refresh(),
                () => toast.error("Something went wrong. Try again.")
              )
            }
          >
            Move back to wishlist
          </Button>
        </section>
      ) : (
        <div className="flex flex-wrap gap-3">
          <Button onClick={() => setBuying(true)} disabled={!online} className="gap-2">
            <ShoppingBagIcon size={18} /> Mark as bought
          </Button>
          {!discovering && (
            <Button
              variant="outline"
              onClick={() => setDiscovering(true)}
              disabled={!online}
              className="gap-2"
            >
              <MagnifyingGlassIcon size={18} /> Find in other stores
            </Button>
          )}
        </div>
      )}

      {discovering && !item.bought && (
        <DiscoveryPanel
          item={{ id: item.id, name: item.name }}
          offered={offered}
          others={others}
          online={online}
          onClose={() => setDiscovering(false)}
          onAdded={() => router.refresh()}
        />
      )}

      <ul className="flex flex-col gap-3">
        {item.links.map((link) => {
          const s = linkSummaries.get(link.id);
          return (
            s && (
              <li key={link.id}>
                <LinkCard
                  link={link}
                  summary={s}
                  lowest={summary.lowest?.id === link.id && !summary.lowest.unavailable}
                  rates={rates}
                  homeCurrency={homeCurrency}
                  onRemove={() => setRemoving(link)}
                />
              </li>
            )
          );
        })}
      </ul>

      {!item.bought && (
        <FloatingCTA
          label="Add link"
          icon={<PlusIcon size={20} weight="bold" />}
          onClick={() => setAdding(true)}
          disabled={!online}
        />
      )}

      <MarkBoughtModal
        isOpen={buying}
        onClose={() => setBuying(false)}
        name={item.name}
        lowest={summary.lowest}
        currencies={[
          ...new Set([
            homeCurrency,
            ...summary.links.flatMap((l) => (l.current ? [l.current.currency] : [])),
          ]),
        ]}
        shops={[
          ...new Set(
            item.links.map(
              (l) => `${storeLabel(l.store, l.url)}${l.region ? ` · ${l.region}` : ""}`
            )
          ),
        ]}
        onSave={async (input) => {
          const result = await markBoughtAction({ itemId: item.id, ...input });
          if (!result.ok) throw new Error(result.message);
          toast.success(`${item.name} moved to Bought`);
          router.push("/");
        }}
      />

      <AddItemModal
        isOpen={adding}
        onClose={() => setAdding(false)}
        onAdded={() => router.refresh()}
        item={{ id: item.id, name: item.name }}
      />
      <ImageModal
        isOpen={changingImage}
        onClose={() => setChangingImage(false)}
        currentUrl={item.imageUrl}
        onSave={async (file) => {
          const key = file ? await uploadItemImage(file, presignImageUploadAction) : null;
          await setItemImageAction({ itemId: item.id, key });
          router.refresh();
        }}
      />
      <RenameModal
        isOpen={renaming}
        onClose={() => setRenaming(false)}
        name={item.name}
        onSave={async (name) => {
          await renameItemAction({ itemId: item.id, name });
          router.refresh();
        }}
      />
      <DeleteItemModal
        isOpen={deleting}
        onClose={() => setDeleting(false)}
        name={item.name}
        reason="all"
        onConfirm={async () => {
          await deleteItemAction({ itemId: item.id });
          router.push("/");
        }}
      />
      {removing && item.links.length <= 1 ? (
        <DeleteItemModal
          isOpen
          onClose={() => setRemoving(null)}
          name={item.name}
          reason="last-link"
          onConfirm={async () => {
            await deleteItemAction({ itemId: item.id });
            router.push("/");
          }}
        />
      ) : (
        <ConfirmDialog
          isOpen={removing !== null}
          onClose={() => setRemoving(null)}
          title="Remove this link?"
          paragraph={
            removing
              ? `${storeLabel(removing.store, removing.url)}${removing.region ? ` · ${removing.region}` : ""} and its price history will be deleted.`
              : ""
          }
          confirmLabel="Remove"
          onConfirm={async () => {
            if (!removing) return;
            const result = await removeLinkAction({ linkId: removing.id });
            if (!result.ok) throw new Error("Couldn't remove that link.");
            router.refresh();
          }}
        />
      )}
    </main>
  );
}

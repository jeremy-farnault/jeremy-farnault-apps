"use client";

import { Breadcrumb } from "@/components/breadcrumb";
import { ItemCard } from "@/components/item-card";
import type { ItemCardData } from "@/components/item-card";
import { ItemFormModal } from "@/components/item-form-modal";
import type { ItemForEdit } from "@/components/item-form-modal";
import { deleteItemAction, updateItemAction } from "@/lib/actions";
import { errorMessage, unwrap } from "@jf/auth/action";
import { FloatingCTA } from "@jf/ui";
import { RowsPlusBottomIcon } from "@phosphor-icons/react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

type ClasserProps = {
  id: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
};
type Props = { classer: ClasserProps; items: ItemCardData[] };

export function ClasserDetailClient({ classer, items }: Props) {
  const router = useRouter();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ItemForEdit | undefined>();
  const [moving, setMoving] = useState<string | null>(null);

  async function moveItem(item: ItemCardData, direction: "up" | "down") {
    if (moving) return;
    const newRank = direction === "up" ? item.rank - 1 : item.rank + 1;
    setMoving(item.id);
    try {
      await unwrap(
        updateItemAction({
          id: item.id,
          name: item.name,
          description: item.description,
          imageKey: item.imageKey,
          rank: newRank,
          removeImage: false,
        })
      );
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setMoving(null);
    }
  }

  async function deleteItem(item: ItemCardData) {
    if (moving) return;
    setMoving(item.id);
    try {
      await unwrap(deleteItemAction({ id: item.id, classerId: classer.id }));
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setMoving(null);
    }
  }

  function openCreate() {
    setEditingItem(undefined);
    setIsModalOpen(true);
  }

  function openEdit(item: ItemCardData) {
    setEditingItem(item);
    setIsModalOpen(true);
  }

  function handleModalClose() {
    setIsModalOpen(false);
  }

  function handleModalSuccess() {
    setIsModalOpen(false);
    router.refresh();
  }

  return (
    <>
      <main className="w-full px-4 pt-6 pb-floating">
        <Breadcrumb crumbs={[{ label: classer.name }]} />

        <header className="mb-6">
          {classer.imageUrl && (
            <div className="relative mb-4 h-48 w-full overflow-hidden rounded-[22px]">
              <Image
                src={classer.imageUrl}
                alt={classer.name}
                fill
                className="object-cover"
                sizes="100vw"
              />
            </div>
          )}
          <h1 className="text-2xl font-bold text-(--text)">{classer.name}</h1>
          {classer.description && (
            <p className="mt-1 text-sm text-(--text-secondary)">{classer.description}</p>
          )}
        </header>

        {items.length === 0 ? (
          <div className="flex justify-center pt-16">
            <p className="text-sm text-(--text-muted)">Nothing here yet.</p>
          </div>
        ) : (
          <ol className="flex flex-col gap-3">
            {items.map((item) => (
              <ItemCard
                key={item.id}
                item={item}
                totalCount={items.length}
                onUp={() => moveItem(item, "up")}
                onDown={() => moveItem(item, "down")}
                onEdit={() => openEdit(item)}
                onDelete={() => deleteItem(item)}
              />
            ))}
          </ol>
        )}
      </main>

      <FloatingCTA
        label="Add an item"
        icon={<RowsPlusBottomIcon size={22} />}
        onClick={openCreate}
      />

      <ItemFormModal
        isOpen={isModalOpen}
        onClose={handleModalClose}
        onSuccess={handleModalSuccess}
        classerId={classer.id}
        itemCount={items.length}
        {...(editingItem ? { item: editingItem } : {})}
      />
    </>
  );
}

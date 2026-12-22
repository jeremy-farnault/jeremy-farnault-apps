"use client";

import { DEFAULT_COLOR, noteFillStyle } from "@/lib/note-utils";
import type { Folder as FolderRow } from "@/lib/queries";
import { isDarkSurface } from "@jf/ui";
import { FolderIcon } from "@phosphor-icons/react/dist/ssr";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { FolderActionsMenu } from "./folder-actions-menu";

type Props = {
  folder: FolderRow;
  allFolders: FolderRow[];
};

export function FolderCard({ folder, allFolders }: Props) {
  const router = useRouter();
  const pointerDownOnCard = useRef(false);
  const [menuVisible, setMenuVisible] = useState(false);

  const bgColor = folder.color ?? DEFAULT_COLOR;
  // A strong (`-600` Blue, Purple or Red Dark) fill is dark in light mode. In dark mode every
  // card takes a deep wash of its colour (see `.note-fill`), and the `--strong-fill-*` tokens fall back to the roles.
  const strongFill = isDarkSurface(bgColor);
  const textStrong = strongFill ? "var(--strong-fill-text)" : "var(--text)";
  const textSoft = strongFill ? "var(--strong-fill-text-soft)" : "var(--text-secondary)";

  useEffect(() => {
    if (window.matchMedia("(pointer: coarse)").matches) setMenuVisible(true);
  }, []);

  return (
    <div
      className="note-fill group relative flex h-[150px] w-full flex-col rounded-[22px] border p-4 shadow-sm hover:brightness-95 transition-[filter] duration-300 ease-in-out"
      style={noteFillStyle(bgColor)}
      onMouseEnter={() => setMenuVisible(true)}
      onMouseLeave={() => setMenuVisible(false)}
    >
      <button
        type="button"
        aria-label={`Open folder ${folder.name}`}
        onPointerDown={() => {
          pointerDownOnCard.current = true;
        }}
        onClick={() => {
          if (!pointerDownOnCard.current) return;
          pointerDownOnCard.current = false;
          router.push(`/${folder.id}`);
        }}
        className="absolute inset-0 rounded-[22px] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
      />

      <div className="relative flex flex-1 flex-col pointer-events-none">
        <div className="flex items-center gap-2">
          <FolderIcon size={20} className="shrink-0" style={{ color: textSoft }} />
          <span className="text-sm font-semibold truncate" style={{ color: textStrong }}>
            {folder.name}
          </span>
        </div>
      </div>

      <div className="relative flex justify-end mt-2">
        <FolderActionsMenu
          folder={folder}
          allFolders={allFolders}
          menuVisible={menuVisible}
          hideDelete
          strongFill={strongFill}
        />
      </div>
    </div>
  );
}

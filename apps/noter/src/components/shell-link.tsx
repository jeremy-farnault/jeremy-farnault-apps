"use client";

import { onShellLinkClick } from "@/lib/local/router";
import type { ComponentProps } from "react";

/**
 * A real link (middle click, copy link and bookmarks work) that moves inside Noter's shell
 * without a page load.
 */
export function ShellLink({ href, onClick, ...props }: ComponentProps<"a"> & { href: string }) {
  return (
    <a
      {...props}
      href={href}
      onClick={(event) => {
        onClick?.(event);
        onShellLinkClick(event);
      }}
    />
  );
}

"use client";

import { CaretRightIcon } from "@phosphor-icons/react";
import { ShellLink } from "./shell-link";

type Crumb = { id: string; name: string; href?: string };

type Props = {
  crumbs: Crumb[];
};

export function Breadcrumb({ crumbs }: Props) {
  return (
    <div className="mb-5 inline-flex rounded-control border border-(--border) bg-(--lift-150) px-4 py-2">
      <nav className="flex items-center gap-1 text-sm text-(--text-muted)">
        <ShellLink href="/" className="hover:text-(--text) transition-colors">
          Home
        </ShellLink>
        {crumbs.map((crumb) => (
          <span key={crumb.id} className="flex items-center gap-1">
            <CaretRightIcon size={12} className="shrink-0" />
            <ShellLink
              href={crumb.href ?? `/${crumb.id}`}
              className="hover:text-(--text) transition-colors"
            >
              {crumb.name}
            </ShellLink>
          </span>
        ))}
      </nav>
    </div>
  );
}

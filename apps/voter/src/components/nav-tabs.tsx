"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/", label: "Vote" },
  { href: "/leaderboard", label: "Leaderboard" },
  { href: "/suggest", label: "Suggest" },
];

/** Voting and the leaderboards, one tap apart. */
export function NavTabs() {
  const pathname = usePathname();
  return (
    <nav className="flex gap-4 text-sm font-medium">
      {TABS.map((tab) => {
        const active = tab.href === "/" ? pathname === "/" : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={
              active
                ? "text-(--text) underline decoration-(--primary) decoration-2 underline-offset-8"
                : "text-(--text-subtle) hover:text-(--text)"
            }
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}

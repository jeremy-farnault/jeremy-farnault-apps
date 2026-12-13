"use client";

import { setHomeCurrency } from "@/lib/actions";
import { CURRENCIES, CURRENCY_FLAGS } from "@/lib/constants";
import { unwrap } from "@jf/auth/action";
import { cn } from "@jf/ui";
import * as Popover from "@radix-ui/react-popover";
import { useState } from "react";

export function CurrencySelector({ homeCurrency }: { homeCurrency: string }) {
  const [open, setOpen] = useState(false);

  async function select(currency: string) {
    setOpen(false);
    await unwrap(setHomeCurrency(currency));
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label="Select home currency"
          className="flex h-10 min-w-10 items-center justify-center rounded-full bg-(--surface-150) px-3 text-xs font-semibold text-(--text-secondary) hover:bg-(--surface-200) hover:text-(--text)"
        >
          {homeCurrency}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          collisionPadding={16}
          className={cn(
            "z-50 w-40 rounded-[22px] bg-(--card) p-2 outline-none",
            "shadow-[0_25px_36px_0_rgba(0,0,0,0.25)]",
            "animate-[overlay-in_0.3s_ease-in-out]"
          )}
        >
          {CURRENCIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => select(c)}
              className={cn(
                "flex w-full items-center gap-2 rounded-[10px] px-3 py-2 text-left text-sm transition-colors",
                c === homeCurrency
                  ? "bg-(--primary) font-semibold text-(--text-on-strong-hue)"
                  : "text-(--text-secondary) hover:bg-(--surface-100)"
              )}
            >
              <span aria-hidden="true">{CURRENCY_FLAGS[c]}</span>
              {c}
            </button>
          ))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

"use client";

import { ArrowsDownUpIcon, CaretDownIcon, type Icon, XIcon } from "@phosphor-icons/react";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import * as SelectPrimitive from "@radix-ui/react-select";
import { type ButtonHTMLAttributes, type ReactNode, forwardRef } from "react";
import { cn } from "../lib/utils";
import { SelectContent, SelectItem } from "./select";

/*
 * The bar above a list: search on the left, filters as pills, sort and icon buttons on the right.
 *
 * One set of elements, laid out two ways. On a phone: search and the icon buttons on top, then
 * sort and the filters in one row that scrolls sideways. From `sm` up, that row's wrapper turns
 * into `display: contents`, so sort and the filters join the bar itself and `order` places them:
 * search, inline filters, a spacer, sort, actions, then (unless inline) the filters on a row of
 * their own.
 */

export interface ToolbarSort<T extends string = string> {
  value: T;
  onValueChange: (value: T) => void;
  options: readonly { value: T; label: string }[];
}

interface ToolbarProps<T extends string> {
  /** The app's `SearchInput`, sized by the toolbar. */
  search?: ReactNode;
  sort?: ToolbarSort<T>;
  /** Pills: `FilterSelect`, `FilterChip`, or a popover on a `FilterPill`. */
  filters?: ReactNode;
  /** Filters beside the search on desktop instead of on a row of their own (when there are few). */
  inlineFilters?: boolean;
  /** Shows "Clear" after the filters. Pass it only while a filter is in use. */
  onClear?: (() => void) | undefined;
  /** `ToolbarButton`s (or links styled with `toolbarButtonClass`), at the right end. */
  actions?: ReactNode;
  className?: string;
}

export function Toolbar<T extends string>({
  search,
  sort,
  filters,
  inlineFilters = false,
  onClear,
  actions,
  className,
}: ToolbarProps<T>) {
  const hasFilters = filters !== undefined || onClear !== undefined;
  return (
    <div className={cn("mb-6 flex flex-wrap items-center gap-x-2 gap-y-3", className)}>
      {search && <div className="order-1 min-w-0 flex-1 sm:w-[280px] sm:flex-none">{search}</div>}
      {actions && (
        <div className="order-2 ml-auto flex shrink-0 items-center gap-2 sm:order-5 sm:ml-0">
          {actions}
        </div>
      )}
      <div aria-hidden className="hidden sm:order-3 sm:block sm:flex-1" />
      {(sort || hasFilters) && (
        <div
          className={cn(
            "order-3 flex w-full items-center gap-2 overflow-x-auto",
            "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:contents"
          )}
        >
          {sort && <SortSelect {...sort} className="sm:order-4" />}
          {hasFilters && (
            <div
              className={cn(
                "flex shrink-0 items-center gap-2",
                inlineFilters ? "sm:order-2" : "sm:order-6 sm:w-full sm:flex-wrap"
              )}
            >
              {filters}
              {onClear && (
                <button
                  type="button"
                  onClick={onClear}
                  className="inline-flex h-9 shrink-0 items-center gap-1 px-2 text-sm font-medium text-(--text-secondary) hover:text-(--text)"
                >
                  <XIcon size={14} />
                  Clear
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** A pill on a phone, the bar's last field from `sm` up. */
function SortSelect<T extends string>({
  value,
  onValueChange,
  options,
  className,
}: ToolbarSort<T> & { className?: string }) {
  return (
    <SelectPrimitive.Root value={value} onValueChange={(v) => onValueChange(v as T)}>
      <SelectPrimitive.Trigger
        aria-label="Sort"
        className={cn(
          "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-(--lift-150) px-3.5",
          "text-sm font-medium whitespace-nowrap text-(--text-secondary)",
          "hover:bg-(--surface-200) focus:outline-none",
          "sm:h-11 sm:w-[200px] sm:rounded-[10px] sm:px-3 sm:font-normal sm:text-(--text)",
          className
        )}
      >
        <ArrowsDownUpIcon size={16} className="shrink-0 text-(--text-secondary)" />
        <span className="min-w-0 flex-1 truncate text-left">
          <SelectPrimitive.Value />
        </span>
        <SelectPrimitive.Icon asChild>
          <CaretDownIcon size={16} className="shrink-0 text-(--text-secondary)" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectContent>
          {options.map((opt) => (
            <SelectItem key={opt.value} value={opt.value}>
              {opt.label}
            </SelectItem>
          ))}
        </SelectContent>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}

/** The look of a filter: dark while it's in use. */
export function filterPillClass(active = false): string {
  return cn(
    "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5",
    "text-sm font-medium whitespace-nowrap transition-colors",
    active
      ? "bg-(--text)/90 text-(--text-inverse)"
      : "bg-(--lift-150) text-(--text-secondary) hover:bg-(--surface-200)"
  );
}

/** A pill button, for a filter that opens its own popover (`Popover.Trigger asChild`). */
export const FilterPill = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean; menu?: boolean }
>(function FilterPill({ active = false, menu = true, children, className, ...props }, ref) {
  return (
    <button ref={ref} type="button" {...props} className={cn(filterPillClass(active), className)}>
      {children}
      {menu && <CaretDownIcon size={14} className="shrink-0 opacity-70" />}
    </button>
  );
});

/** A pill that opens a panel of its own, such as a date range. */
export function FilterPopover({
  label,
  icon,
  active = false,
  children,
  className,
}: {
  label: ReactNode;
  icon?: ReactNode;
  active?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <PopoverPrimitive.Root>
      <PopoverPrimitive.Trigger asChild>
        <FilterPill active={active}>
          {icon}
          {label}
        </FilterPill>
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="start"
          sideOffset={6}
          className={cn(
            "z-50 flex flex-col gap-3 rounded-[14px] bg-(--card) p-3",
            "shadow-(--shadow-modal) outline-none",
            className
          )}
        >
          {children}
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}

/** An on/off filter, such as a category. */
export function FilterChip({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={filterPillClass(selected)}
    >
      {children}
    </button>
  );
}

/** A filter with one value out of a list. `active` when it isn't the "any" value. */
export function FilterSelect<T extends string>({
  value,
  onValueChange,
  options,
  active,
  label,
  display,
}: {
  value: T;
  onValueChange: (value: T) => void;
  options: readonly { value: T; label: string }[];
  active: boolean;
  /** The trigger's accessible name, such as "Rating". */
  label: string;
  /** What the pill says, when not the chosen option's label (such as "Rating 8+"). */
  display?: ReactNode;
}) {
  return (
    <SelectPrimitive.Root value={value} onValueChange={(v) => onValueChange(v as T)}>
      <SelectPrimitive.Trigger
        aria-label={label}
        className={cn(filterPillClass(active), "focus:outline-none")}
      >
        <SelectPrimitive.Value>{display}</SelectPrimitive.Value>
        <SelectPrimitive.Icon asChild>
          <CaretDownIcon size={14} className="shrink-0 opacity-70" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectContent>
          {options.map((opt) => (
            <SelectItem key={opt.value} value={opt.value}>
              {opt.label}
            </SelectItem>
          ))}
        </SelectContent>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}

/** The look of a toolbar icon button, for links (`<Link className={toolbarButtonClass()}>`). */
export function toolbarButtonClass(pressed = false): string {
  return cn(
    "flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] transition-colors",
    pressed
      ? "bg-(--surface-200) text-(--text)"
      : "bg-(--lift-150) text-(--text-secondary) hover:bg-(--surface-200) hover:text-(--text)"
  );
}

/** An icon button at the toolbar's right end. Inside a `ToolbarGroup`, pass `grouped`. */
export const ToolbarButton = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & {
    icon: Icon;
    label: string;
    pressed?: boolean;
    grouped?: boolean;
  }
>(function ToolbarButton(
  { icon: IconComponent, label, pressed, grouped = false, className, ...props },
  ref
) {
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      title={label}
      {...(pressed !== undefined && { "aria-pressed": pressed })}
      {...props}
      className={cn(
        grouped
          ? cn(
              "flex h-10 w-10 items-center justify-center rounded-[10px] transition-colors",
              pressed
                ? "bg-(--surface-raised) text-(--text) card-raised"
                : "text-(--text-secondary) hover:text-(--text)"
            )
          : toolbarButtonClass(pressed),
        className
      )}
    >
      <IconComponent size={grouped ? 18 : 20} />
    </button>
  );
});

/** Icon buttons that switch between views, held together. */
export function ToolbarGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <fieldset
      aria-label={label}
      className="m-0 flex shrink-0 items-center gap-0.5 rounded-[12px] border-0 bg-(--lift-150) p-0.5"
    >
      {children}
    </fieldset>
  );
}

import { type HTMLAttributes, createElement } from "react";
import { cn } from "../lib/utils";

/**
 * - `list`: a row in a list (16 × 12 padding, the light fill, flat).
 * - `tile`: a card in a grid or a feed (16 padding, the light fill, the resting shadow).
 * - `panel`: a section that holds rows or a chart (20 padding, the stronger fill, flat). Rows
 *   inside a panel are `list` cards: the light fill sits on the stronger one.
 */
export type CardSize = "list" | "tile" | "panel";

const SIZE: Record<CardSize, string> = {
  list: "gap-2 bg-(--lift-100) px-4 py-3",
  tile: "gap-3 bg-(--lift-100) p-4 card-raised",
  panel: "gap-3 bg-(--lift-150) p-5",
};

/** The look of a card, for an element that can't be a `Card` (a link, a Radix part). */
export function cardClass(size: CardSize = "panel"): string {
  return cn("flex flex-col rounded-card surface-blur", SIZE[size]);
}

type CardProps = HTMLAttributes<HTMLElement> & {
  size?: CardSize | undefined;
  /** The element to draw: a `section`, an `li`, a `details`… Defaults to a `div`. */
  as?: "div" | "section" | "article" | "li" | "details" | "dl" | "aside" | undefined;
};

/** A card: the fill, corner and padding of one of three sizes. */
export function Card({ size = "panel", as = "div", className, ...props }: CardProps) {
  return createElement(as, { ...props, className: cn(cardClass(size), className) });
}

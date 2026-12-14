import { extractPlainText } from "@jf/ui/rich-text";

/** Accents stripped and lower-cased, so "Crème" and "creme" match. */
export function foldText(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** What `search_vector` indexes: the title and the body's text, never the editor JSON. */
export function noteSearchText(title: string | null, body: string | null): string {
  return foldText(`${title ?? ""} ${extractPlainText(body, Number.POSITIVE_INFINITY)}`).trim();
}

/** Each word of the query as a prefix, all required: "crè bru" → "cre:* & bru:*". */
export function toPrefixTsQuery(raw: string): string {
  return (foldText(raw).match(/[\p{L}\p{N}]+/gu) ?? []).map((w) => `${w}:*`).join(" & ");
}

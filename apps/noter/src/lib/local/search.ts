import { foldText, tokenizeQuery } from "../search-text";
import type { LocalNote } from "./db";

// Search on the device: instant on every keystroke, and offline. A scan over each note's
// precomputed `searchText` (the string the server indexes) is plenty at a few hundred notes.
// Its ranking is simple and on purpose not an imitation of Postgres's `ts_rank`: the server's
// results replace these when they arrive.

const LIMIT = 50;

const words = (text: string) => text.match(/[\p{L}\p{N}]+/gu) ?? [];

/**
 * 3: the title starts with the query's first word; 2: a word of the title matches one of the
 * query's; 1: only the body matches.
 */
function rank(note: LocalNote, tokens: string[]): number {
  const title = words(foldText(note.title ?? ""));
  if (tokens[0] && title[0]?.startsWith(tokens[0])) return 3;
  if (tokens.some((token) => title.some((word) => word.startsWith(token)))) return 2;
  return 1;
}

/** Live notes in which every word of the query starts a word, best first, at most 50. */
export function localSearchNotes(notes: LocalNote[], query: string): LocalNote[] {
  const tokens = tokenizeQuery(query);
  if (tokens.length === 0) return [];
  return notes
    .filter((note) => note.archivedAt === null)
    .filter((note) => {
      const noteWords = words(note.searchText);
      return tokens.every((token) => noteWords.some((word) => word.startsWith(token)));
    })
    .map((note) => ({ note, rank: rank(note, tokens) }))
    .sort((a, b) => b.rank - a.rank || b.note.updatedAt.getTime() - a.note.updatedAt.getTime())
    .slice(0, LIMIT)
    .map(({ note }) => note);
}

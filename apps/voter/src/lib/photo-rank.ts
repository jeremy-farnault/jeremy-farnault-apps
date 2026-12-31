import type { PhotoCandidate } from "@/service/adapters";

/** Below this many pixels on the short side, a photo would look soft on a card. */
export const MIN_SHORT_SIDE = 600;

/**
 * Whether a licence lets Voter reuse and crop the photo, ads included later: CC BY and CC BY-SA
 * (any version), CC0 and public domain. Never non-commercial (NC) or no-derivatives (ND).
 */
export function allowedLicence(name: string): boolean {
  const n = name
    .toLowerCase()
    .replace(/[\s_-]+/g, " ")
    .trim();
  if (/\bnc\b|\bnd\b|non ?commercial|no ?deriv/.test(n)) return false;
  if (/^cc ?0\b|^cc zero\b|public domain|^pd\b|^pdm\b/.test(n)) return true;
  return /^cc by( sa)?( \d(\.\d)?)?\b/.test(n);
}

/** Words in a title that usually mean more than one person in the photo. */
const GROUP = /\b(with|and|&|cast|crew|team|group|band|family)\b/i;

/**
 * How good a candidate looks for a card, higher is better; null when it's too small to use.
 * Larger, portrait, recent photos of one person score best.
 */
export function candidateScore(c: PhotoCandidate, now: Date): number | null {
  const short = Math.min(c.width, c.height);
  if (short < MIN_SHORT_SIDE) return null;
  const megapixels = (c.width * c.height) / 1_000_000;
  let score = Math.min(Math.log2(megapixels + 1), 4);
  const ratio = c.height / c.width;
  score += ratio >= 1.15 ? 2 : ratio >= 0.9 ? 1 : 0;
  if (c.takenAt) {
    const years = (now.getTime() - new Date(c.takenAt).getTime()) / (365.25 * 24 * 3600 * 1000);
    score += years <= 3 ? 3 : years <= 8 ? 1.5 : 0;
  } else score += 0.5;
  if (GROUP.test(c.title)) score -= 5;
  return score;
}

/** Usable candidates, best first. */
export function rankCandidates(candidates: PhotoCandidate[], now: Date): PhotoCandidate[] {
  return candidates
    .map((c) => ({ c, score: candidateScore(c, now) }))
    .filter((r): r is { c: PhotoCandidate; score: number } => r.score !== null)
    .sort((a, b) => b.score - a.score)
    .map((r) => r.c);
}

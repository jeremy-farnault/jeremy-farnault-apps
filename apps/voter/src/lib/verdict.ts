import type { Matchup } from "@/service";

/** Below this many earlier votes on a pair, a percentage would mislead ("100% of 1 vote"). */
export const MIN_VOTES_FOR_SHARE = 5;

/**
 * What to tell a voter right after they pick a side: the share of everyone (their own vote
 * included) who picked the same person, or that they're one of the first to judge the pair.
 */
export function verdictMessage(matchup: Matchup, picked: "left" | "right"): string {
  const { left, right } = matchup.verdict;
  const earlier = left + right;
  if (earlier < MIN_VOTES_FOR_SHARE) return "You're one of the first to judge this pair";
  const agree = (picked === "left" ? left : right) + 1;
  const share = Math.round((agree / (earlier + 1)) * 100);
  return `${share}% picked ${matchup[picked].name}`;
}

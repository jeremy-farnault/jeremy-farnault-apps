"use server";

import { signedInUserId } from "@/lib/auth-guards";
import { type SuggestionCandidate, voterService } from "@/service";
import { VoterError } from "@/service/errors";

export async function searchPeopleAction(query: string): Promise<SuggestionCandidate[]> {
  if (!(await signedInUserId())) return [];
  return voterService().searchPeople(query);
}

export type SuggestResult =
  | { ok: true }
  | { ok: false; message: string; existingPersonId?: string };

export async function suggestPersonAction(wikidataId: string): Promise<SuggestResult> {
  const userId = await signedInUserId();
  if (!userId) return { ok: false, message: "Sign in to suggest people" };
  try {
    await voterService().suggestPerson(userId, wikidataId);
    return { ok: true };
  } catch (error) {
    if (!(error instanceof VoterError)) throw error;
    if (error.code === "duplicate") {
      return { ok: false, message: "Already on Voter", existingPersonId: error.message };
    }
    return { ok: false, message: error.message };
  }
}

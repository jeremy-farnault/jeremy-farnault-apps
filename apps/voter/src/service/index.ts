import { voterDb } from "../db/client";
import { wikidataApi } from "../lib/wikidata";
import type { SafetyCheckAdapter } from "./adapters";
import { systemClock } from "./adapters";
import { type VoterService, createVoterService } from "./voter-service";

// The real safety-check adapter lands with uploads (ticket 10).
const safetyCheck: SafetyCheckAdapter = {
  check: () => Promise.reject(new Error("The photo safety check arrives with uploads (ticket 10)")),
};

let _service: VoterService | undefined;

/** The app's Voter service, wired to Voter's own database. */
export function voterService(): VoterService {
  _service ??= createVoterService({
    db: voterDb,
    clock: systemClock,
    wikidata: wikidataApi,
    safetyCheck,
  });
  return _service;
}

export type {
  LeaderboardFilters,
  LeaderboardRow,
  Matchup,
  MatchupSide,
  PendingPerson,
  PersonEdits,
  PersonPage,
  PoolStanding,
  Preferences,
  SuggestionCandidate,
  Trend,
  VoterService,
} from "./voter-service";

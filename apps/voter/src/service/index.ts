import { voterDb } from "../db/client";
import type { SafetyCheckAdapter, WikidataAdapter } from "./adapters";
import { systemClock } from "./adapters";
import { type VoterService, createVoterService } from "./voter-service";

// The real Wikidata and safety-check adapters land with the tickets that use them.
const wikidata: WikidataAdapter = {
  getPerson: () =>
    Promise.reject(new Error("Wikidata lookup arrives with suggestions (ticket 09)")),
};
const safetyCheck: SafetyCheckAdapter = {
  check: () => Promise.reject(new Error("The photo safety check arrives with uploads (ticket 10)")),
};

let _service: VoterService | undefined;

/** The app's Voter service, wired to Voter's own database. */
export function voterService(): VoterService {
  _service ??= createVoterService({ db: voterDb, clock: systemClock, wikidata, safetyCheck });
  return _service;
}

export type {
  LeaderboardFilters,
  LeaderboardRow,
  Matchup,
  MatchupSide,
  PersonPage,
  PoolStanding,
  Preferences,
  Trend,
  VoterService,
} from "./voter-service";

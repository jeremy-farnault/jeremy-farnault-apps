import { voterDb } from "../db/client";
import { s3PhotoStore } from "../lib/photo-store";
import { rekognitionSafetyCheck } from "../lib/safety-check";
import { wikidataApi } from "../lib/wikidata";
import { systemClock } from "./adapters";
import { type VoterService, createVoterService } from "./voter-service";

let _service: VoterService | undefined;

/** The app's Voter service, wired to Voter's own database. */
export function voterService(): VoterService {
  _service ??= createVoterService({
    db: voterDb,
    clock: systemClock,
    wikidata: wikidataApi,
    safetyCheck: rekognitionSafetyCheck,
    photoStore: s3PhotoStore,
  });
  return _service;
}

export type {
  LeaderboardFilters,
  LeaderboardRow,
  Matchup,
  MatchupSide,
  NewPhoto,
  OpenReport,
  PendingPerson,
  PersonEdits,
  PersonPage,
  PoolStanding,
  Preferences,
  ReportReason,
  SuggestionCandidate,
  TakedownRequest,
  Trend,
  VoterService,
} from "./voter-service";

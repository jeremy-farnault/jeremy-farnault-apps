import { voterDb } from "../db/client";
import { commonsSource } from "../lib/commons";
import { flickrSource } from "../lib/flickr";
import { sharpImages } from "../lib/images";
import { s3PhotoStore } from "../lib/photo-store";
import { httpRemoteImages } from "../lib/remote-images";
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
    remoteImages: httpRemoteImages,
    // Flickr needs an API key; without one the photo picker searches Commons alone.
    photoSources: process.env.FLICKR_API_KEY
      ? [commonsSource, flickrSource(process.env.FLICKR_API_KEY)]
      : [commonsSource],
    images: sharpImages,
    // Leaderboards are the same for everyone: built about once a minute, not per view.
    leaderboardCacheSeconds: 60,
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
  Opponent,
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
  YourTop,
} from "./voter-service";

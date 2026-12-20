import { balance } from '../balance/balance'
import { advance } from './game'
import { migrate, VITALS, type Gender } from './state'

/** What the badge in the monorepo apps shows, from the stored save. */
export type BadgeStatus =
  /** A furyo: name, gender (for the portrait), and whether a vital is below the low line (the red dot). */
  | { status: 'furyo'; name: string; gender: Gender; needsYou: boolean; over: boolean }
  /** A save this copy of the logic can't read (the game moved to a newer state version): no red dot. */
  | { status: 'unknown' }

/**
 * Catches the stored furyo up to `now` (without saving it) and says whether he needs you:
 * a vital below `balance.lowVital`, his game over, or a graduation not seen yet. Takes the save as stored, so a
 * caller with an older copy of the logic gets `unknown` rather than an error.
 */
export function badgeStatus(stored: unknown, now: number): BadgeStatus {
  const state = migrate(stored)
  if (!state) return { status: 'unknown' }
  const caughtUp = advance(state, Math.max(now, state.lastUpdated)).state
  const low = VITALS.some((v) => caughtUp.stats[v] < balance.lowVital)
  const over = caughtUp.over !== null
  // He graduated and the player hasn't seen it yet (careers ticket 05).
  const graduated = !over && caughtUp.graduation.career !== null && !caughtUp.graduation.seen
  return { status: 'furyo', name: caughtUp.name, gender: caughtUp.gender, needsYou: low || over || graduated, over }
}

/**
 * The weather (weather and seasons ticket 01), pure: worked out from the local
 * date and time alone, so it's the same for every player in a time zone, and
 * catch-up, the week simulation and the badge's copy can all use it. No clock,
 * no Math.random: each block's rolls come from a seed made of its date and
 * place in the day.
 */
import { balance } from '../balance/balance'
import { localDay, moment, MS_PER_DAY, wallClock } from './localTime'
import { roll } from './random'
import type { StanceId } from './state'

export const WEATHERS = ['clear', 'cloudy', 'rain', 'snow'] as const
export type Weather = (typeof WEATHERS)[number]
export type Season = keyof typeof balance.weather.seasons

const HOUR = 60 * 60 * 1000

/** The season of a local day (a wall time at its midnight). */
export function seasonOf(day: number): Season {
  const month = new Date(day).getUTCMonth() + 1
  const seasons = balance.weather.seasons
  for (const id of Object.keys(seasons) as Season[]) if ((seasons[id].months as readonly number[]).includes(month)) return id
  return 'spring'
}

/** A block of the day, counted from the epoch's first local day: day × blocks + its place in the day. */
function blockAt(wall: number): number {
  const day = Math.floor(wall / MS_PER_DAY)
  const hour = (wall - day * MS_PER_DAY) / HOUR
  const starts = balance.weather.blockStarts
  let place = 0
  for (let i = 0; i < starts.length; i++) if (hour >= starts[i]!) place = i
  return day * starts.length + place
}

const dayOfBlock = (block: number) => Math.floor(block / balance.weather.blockStarts.length) * MS_PER_DAY

/** A roll in 0–1 for this block and purpose: the same every time. */
const rollFor = (block: number, salt: number) => roll((Math.imul(block, 2654435761) ^ Math.imul(salt, 40503)) >>> 0).value

/** A fresh draw from the block's season's odds. */
function draw(block: number): Weather {
  const odds = balance.weather.seasons[seasonOf(dayOfBlock(block))].odds
  let r = rollFor(block, 1)
  for (const w of WEATHERS) {
    r -= odds[w]
    if (r < 0) return w
  }
  return 'clear'
}

/** The block's weather: the one before kept (if its season allows it), else a draw; at most `lookBack` blocks back. */
function weatherOf(block: number, depth = 0): Weather {
  const { keepChance, lookBack } = balance.weather
  if (depth >= lookBack || rollFor(block, 2) >= keepChance) return draw(block)
  const before = weatherOf(block - 1, depth + 1)
  return balance.weather.seasons[seasonOf(dayOfBlock(block))].odds[before] > 0 ? before : draw(block)
}

/** The weather at `t` in `timeZone`, and when its block ends. */
export function weatherAt(t: number, timeZone: string): { weather: Weather; endsAt: number } {
  const block = weatherOf(blockAt(wallClock(t, timeZone)))
  const starts = balance.weather.blockStarts
  const day = localDay(t, timeZone)
  const place = blockAt(wallClock(t, timeZone)) % starts.length
  const next = place + 1 < starts.length ? day + starts[place + 1]! * HOUR : day + MS_PER_DAY + starts[0]! * HOUR
  return { weather: block, endsAt: moment(next, timeZone) }
}

/** What `weather` does to a stance's gain: ×0.8, ×1.2… or 1 when nothing. */
export function weatherFactor(stance: StanceId, weather: Weather): number {
  const effects: Partial<Record<StanceId, number>> = balance.weather.effects[weather]
  return effects[stance] ?? 1
}

/** The weather a stance started in, and what it does to its gain: it holds for the whole stance. */
export function stanceWeather(stance: { id: StanceId; startedAt: number }, timeZone: string): { weather: Weather; factor: number } {
  const { weather } = weatherAt(stance.startedAt, timeZone)
  return { weather, factor: weatherFactor(stance.id, weather) }
}

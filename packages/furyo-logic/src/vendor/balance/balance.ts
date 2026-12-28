/**
 * Every number the game logic uses, as plain data. Tune here, never in logic.
 * Tuned in ticket 12 against the spec's targets and locked by the week
 * simulation (src/logic/week.test.ts): a player who checks in at 08:00,
 * 12:30, 18:00 and 21:30 makes no care mistakes, and the yen holds over a
 * month. Change a number, run the tests.
 *
 * The daily routine the numbers are built around (refinements ticket 01,
 * "half the work"): a 2 h Cook at breakfast and an Onigiri for lunch; the
 * other check-ins refill a vital only when it's low, and otherwise go to
 * Hustle or growth. At most half the stance time goes to vitals.
 */
/**
 * The stances' amounts for 30 min (balance pass ticket 01, Jérémy's numbers):
 * every growth stance gains the same and every stat a stance costs loses the
 * same, so no stance is the obvious best. Since the chore *Retune Cook and
 * long stances* (2026-12-28) a 2 h run is ×3 (see `totals`): a 2 h growth
 * stance is +4.5 played perfectly (+2.25 unplayed) and costs 3 of a growth
 * stat; a 2 h vital stance is +60 and costs 15 of a vital. Growth is slow on
 * purpose: about one growth stance a day puts one stat near 100 around day 20
 * (the growth gain went from 2.5 to 1.5 to keep that, as food got easier).
 */
const GROWTH_GAIN = 1.5
const GROWTH_COST = 1
const VITAL_GAIN = 20
const VITAL_COST = 5

export const balance = {
  /**
   * A new furyo's stats. The vitals are the POC's; the growth stats start at
   * 0 (balance pass ticket 01): everything he becomes is earned in play.
   */
  start: {
    stamina: 80,
    belly: 50,
    style: 100,
    yen: 1000,
    smarts: 0,
    rep: 0,
    guts: 0,
    power: 0,
  },

  /**
   * Vital points lost per hour, awake. Belly is the clock: full → 25% in
   * 9 h, → 0 in 12 h (it was 7 h in v1, which took two 2 h Cooks a day and
   * left no time for anything else; refinements ticket 01 halved the work).
   * Stamina and style are slower (full → 0 in 40 h and 50 h), and stamina
   * mostly comes back with sleep. Each vital keeps its own rate. Growth
   * stats and yen never decay.
   */
  decayPerHour: {
    stamina: 2.5,
    belly: 100 / 16,
    style: 2,
  },
  /**
   * Instant boosts, sold at the konbini. From the POC: its five items, plus
   * its Cram Burst and Rounds as the cram book and the arcade round. The
   * three vital items give a quarter of a vital for ¥100, half an hour of
   * Hustle pay. Growth items (balance pass ticket 04) all give +10 and
   * cost `price` + `perPoint` × their stat: the weakest stat's item is
   * always the cheapest, so yen helps a stat catch up and never favours
   * one. Each copy already owned or earlier in the cart counts as +10 to
   * the stat, so stocking up while it's low doesn't work.
   */
  items: {
    wetWipes: { stat: 'style', amount: 25, price: 100, perPoint: 0 },
    onigiri: { stat: 'belly', amount: 25, price: 100, perPoint: 0 },
    energyDrink: { stat: 'stamina', amount: 25, price: 100, perPoint: 0 },
    manga: { stat: 'guts', amount: 10, price: 500, perPoint: 20 },
    proteinShake: { stat: 'power', amount: 10, price: 500, perPoint: 20 },
    cramBook: { stat: 'smarts', amount: 10, price: 500, perPoint: 20 },
    arcadeRound: { stat: 'rep', amount: 10, price: 500, perPoint: 20 },
  },

  /**
   * One of each vital item, so a new furyo has a quick fix before the
   * welcome gift on day 3. The growth items are no longer given: buying
   * them is what spare yen is for.
   */
  starterInventory: {
    wetWipes: 1,
    onigiri: 1,
    energyDrink: 1,
    manga: 0,
    proteinShake: 0,
    cramBook: 0,
    arcadeRound: 0,
  },

  /**
   * Stances: one at a time, each gains one stat and pays another, at a named
   * spot in one of the rooms (`spot`). Only these
   * two stats move while it runs (neither decays). Totals per duration, from
   * the 30-min ones: 15 min gives 60% and 2 h gives 200%, so longer stances
   * give more in total but less per minute. The amounts are the constants
   * above (balance pass ticket 01). Hustle: ¥100 for 30 min, ¥200 for 2 h;
   * Slack costs ¥50 for 30 min.
   */
  stances: {
    nap: { spot: 'futon', gain: 'stamina', cost: 'belly', totals: totals(VITAL_GAIN, VITAL_COST) },
    // Food was a pain after the balance pass (Jérémy, 2026-12-27): Cook gives 10 / 25 / 60, not on the common scale.
    cook: { spot: 'stove', gain: 'belly', cost: 'power', totals: totals(25, GROWTH_COST, { '15m': 10, '2h': 60 }) },
    cram: { spot: 'desk', gain: 'smarts', cost: 'guts', totals: totals(GROWTH_GAIN, GROWTH_COST) },
    slack: { spot: 'sofa', gain: 'guts', cost: 'yen', totals: totals(GROWTH_GAIN, 50) },
    squat: { spot: 'kerb', gain: 'rep', cost: 'smarts', totals: totals(GROWTH_GAIN, GROWTH_COST) },
    train: { spot: 'pullUpBar', gain: 'power', cost: 'style', totals: totals(GROWTH_GAIN, VITAL_COST) },
    sento: { spot: 'sento', gain: 'style', cost: 'stamina', totals: totals(VITAL_GAIN, VITAL_COST) },
    hustle: { spot: 'hustle', gain: 'yen', cost: 'rep', totals: totals(100, GROWTH_COST) },
  },

  /** Stance lengths, in minutes. */
  durations: {
    '15m': 15,
    '30m': 30,
    '2h': 120,
  },

  /**
   * How a stance's totals spread over its time: the gain is back-loaded
   * (the POC's "exponential", total × (e^p − 1) / (e − 1)), the cost linear.
   */
  curves: {
    gain: 'backLoaded',
    cost: 'linear',
  },

  /**
   * Sleep, on a schedule in local time (minutes after midnight). Decay runs
   * at `decayFactor` of its awake speed while he sleeps. Waking on his own
   * gives stamina (the POC's +35, now +40, and no longer −30 belly and −25
   * style, which made the morning the most dangerous moment). Being woken
   * early costs 20 stamina only, as ticket 08 described it.
   * `defaultTimeZone` is only for saves from before ticket 08; the client
   * sets the device's.
   */
  sleep: {
    window: { start: 23 * 60, end: 7 * 60 },
    defaultTimeZone: 'Europe/Stockholm',
    decayFactor: 0.25,
    naturalWake: { stamina: 40, belly: 0, style: 0 },
    earlyWake: { stamina: -20, belly: 0, style: 0 },
  },

  /**
   * Calendar events, in local time (the furyo's time zone).
   * Times are minutes after midnight, weekdays 0 for Sunday, month days 1–28
   * so every month has them. `effects` change stats, `items` add to the
   * inventory. The daily morning training (+10 power, +5 guts) is gone since
   * the balance pass (ticket 01): growth is earned in play. The hygiene
   * inspection is a `check`: `pass` when the stat is at least `atLeast`,
   * else `fail`.
   *
   * The economy: the weekly allowance (¥1,000) pays for his lunches (seven
   * Onigiri, ¥700) and a share of the monthly rent (¥1,000), leaving a few
   * hundred yen a month. Hustle and visitors (the Friend's bonus) add to it;
   * fines and setbacks take from it.
   */
  calendar: {
    rent: { when: { every: 'month', day: 1, time: 0 }, effects: { yen: -1000 }, items: {} },
    allowance: { when: { every: 'week', weekday: 1, time: 8 * 60 }, effects: { yen: 1000 }, items: {} },
    welcomeGift: { when: { once: 'afterBirth', minutes: 48 * 60 }, effects: { yen: 100 }, items: { onigiri: 2, energyDrink: 1 } },
    /**
     * A check (refinements ticket 06): with `stat` at `atLeast` or more he
     * passes, else he fails. Inspections only fine since the balance pass
     * (ticket 02): passing gives nothing.
     */
    hygieneInspection: {
      when: { every: 'month', day: 15, time: 12 * 60 },
      effects: {},
      items: {},
      check: { stat: 'style', atLeast: 60, pass: {}, fail: { yen: -500, rep: -3 } },
    },
    /**
     * One inspection per growth stat, once in his life, on a day counted as
     * his graduation is (balance pass ticket 02). The thresholds follow the
     * routine's pace; failing costs 3 of the stat.
     */
    popQuiz: {
      when: { once: 'onDay', day: 7, time: 10 * 60 },
      effects: {},
      items: {},
      check: { stat: 'smarts', atLeast: 8, pass: {}, fail: { smarts: -3 } },
    },
    turfCheck: {
      when: { once: 'onDay', day: 12, time: 18 * 60 },
      effects: {},
      items: {},
      check: { stat: 'rep', atLeast: 12, pass: {}, fail: { rep: -3 } },
    },
    senpaiDare: {
      when: { once: 'onDay', day: 17, time: 18 * 60 },
      effects: {},
      items: {},
      check: { stat: 'guts', atLeast: 16, pass: {}, fail: { guts: -3 } },
    },
    fitnessTest: {
      when: { once: 'onDay', day: 22, time: 10 * 60 },
      effects: {},
      items: {},
      check: { stat: 'power', atLeast: 20, pass: {}, fail: { power: -3 } },
    },
  },

  /**
   * The neglect ladder (the spec's numbers). A vital at 0 for `mistakeAfterHours`
   * is a care mistake (once per stretch at 0), with a setback. The setback
   * climbs with the mistakes in the last `windowHours`: the first collapses
   * him, the second gets him fined, the third gets him kicked out, and that
   * third is game over. A vital at 0 for `gameOverAtZeroHours` straight is
   * game over too. Setbacks: two days of lunch, half a week's allowance, a
   * week's allowance.
   */
  neglect: {
    mistakeAfterHours: 2,
    windowHours: 48,
    gameOverMistakes: 3,
    gameOverAtZeroHours: 24,
    setbacks: {
      collapsed: { yen: -200, rep: -5 },
      fined: { yen: -500, rep: -10 },
      kickedOut: { yen: -1000, rep: -20 },
    },
  },

  /**
   * Visitors: they only come while the game is open. The client brings one
   * every `arrivalMinutes` (a random pick between min and max), choosing who
   * by `weight`. Each waits `windowMinutes` for an answer, then leaves with
   * no effect. Numbers are a starting point for ticket 12.
   */
  visitors: {
    arrivalMinutes: { min: 4, max: 12 },
    /** Opening the game after `quietHours` with no visitor: the first one comes within `firstArrivalMinutes` (refinements ticket 05). */
    firstArrivalMinutes: { min: 1, max: 2 },
    quietHours: 4,
    windowMinutes: 2,
    kinds: {
      /*
       * Since the balance pass (ticket 03) each visitor stands for one growth
       * stat, +5 when it goes well and −3 when it doesn't: the Friend Smarts,
       * the Cop Rep, Obaachan Guts, the Rival Power.
       */
      /**
       * A fight: he wins if a roll in [0, 1) falls under his chance, which
       * is (base + guts × gutsWeight + power × powerWeight) / 100, kept
       * between minChance and maxChance: 30% for a new furyo, 90% at 100
       * guts and 100 power.
       */
      rival: {
        weight: 3,
        fight: { base: 30, gutsWeight: 0.3, powerWeight: 0.3, minChance: 0.3, maxChance: 0.9, win: { power: 5 }, lose: { stamina: -30, power: -3 } },
        backOff: { power: -3 },
      },
      /** Asks to copy his homework (the money loan is gone; loans in old saves are still repaid). */
      friend: { weight: 2, help: { smarts: 5 }, refuse: { smarts: -3 } },
      /** Checks his style: under `styleBelow`, a fine (it takes only what's left); otherwise `pass`, for looking sharp. */
      cop: { weight: 2, styleBelow: 50, fine: { yen: -500, rep: -3 }, pass: { rep: 5 } },
      /** Obaachan forgot her lunch: sharing one of `food` with her gives him `effects`; not today costs `refuse`. */
      obaachan: { weight: 2, food: 'onigiri', effects: { guts: 5 }, refuse: { guts: -3 } },
      /** Drops `count` free items, each picked from `items` by the seed: vital items only (balance pass). */
      delivery: { weight: 1, count: 2, items: ['onigiri', 'energyDrink', 'wetWipes'] },
    },
  },

  miniGames: {
    /**
     * Mini-games (v2): the stances that have one, played at the spot. Unplayed,
     * such a stance pays `unplayed` of its gain; a score from 0 to 1 scales it up
     * to the full gain (`unplayed + (1 - unplayed) × score`). The cost is
     * unchanged. The pilot: Train (ticket 02), then Cram (ticket 03), each
     * listed once its game is built. `stars`: the score each star needs (1, 2, 3).
     */
    stances: ['train', 'cram', 'slack', 'squat', 'hustle', 'nap', 'cook', 'sento'] as const,
    unplayed: 0.5,
    stars: [0, 0.6, 0.9],
    /**
     * Train (mini-games ticket 02): pull-ups. A bar sweeps across the track and
     * back, one way in `sweepMs`; each tap is a rep, good when the bar is inside
     * that rep's zone (centred on `zones[rep]`, `zoneWidth` wide, on a 0–1
     * track). One rep per zone: 8 reps, about 10–15 s. Since mini-games 4
     * ticket 01 each good rep quickens the sweep and narrows the zone, evenly,
     * down to `lastSweepMs` and `lastZoneWidth` for the 8th after 7 good ones.
     */
    train: {
      sweepMs: 1100,
      lastSweepMs: 650,
      zoneWidth: 0.22,
      lastZoneWidth: 0.12,
      zones: [0.5, 0.72, 0.3, 0.62, 0.38, 0.78, 0.22, 0.5],
    },
    /**
     * Cram (mini-games ticket 03): memory. A sequence of `length` icons (of the
     * ten since mini-games 4) flashes one at a time, `flashMs` each with `gapMs` between, then the
     * player taps them back in order. The score is how far they got. About
     * 10–15 s.
     */
    /**
     * Look busy, Slack's game (mini-games 2 ticket 01): hold to slack off and
     * fill the meter (`fillMs` of holding fills it); the landlord peeks
     * `peeks` times, each a `creakMs` warning then `lookMs` looking, spread at
     * random over `durationMs` (at least `gapMs` between them). Holding while
     * he looks costs `caughtCost` of the meter. A full meter ends it early.
     * Since mini-games 4 ticket 02 each creak warns for a seeded
     * `minCreakMs`–`maxCreakMs` (0.6 s before), and `fakes` creaks are fake:
     * the door opens a little, then closes in `closeMs`, and he doesn't look.
     * The game is 18 s (15) to fit them, and the meter fills in 8 s (7).
     */
    lookBusy: {
      durationMs: 18_000,
      fillMs: 8_000,
      peeks: 4,
      fakes: 2,
      minCreakMs: 300,
      maxCreakMs: 900,
      lookMs: 1_000,
      closeMs: 500,
      gapMs: 900,
      caughtCost: 0.25,
    },
    /**
     * Glare, Squat's game (mini-games 2 ticket 02): `passers` people walk past
     * the konbini, one every `everyMs`, each crossing in a seeded
     * `minWalkMs`–`maxWalkMs`; `punks` of them are punks to stare down, the
     * rest bystanders of eight kinds, to leave alone. Score: punks stared down,
     * minus wrong glares, over the punks. Mini-games 4 ticket 02: 18 people,
     * 12 punks (12 and 8), six new kinds, each at their own pace (2.4 s).
     */
    glare: {
      passers: 18,
      punks: 12,
      everyMs: 900,
      minWalkMs: 1_200,
      maxWalkMs: 2_800,
    },
    /**
     * Scrub, the Sento's game (mini-games 3 ticket 03): his back is a grid of
     * `cols` × `rows` cells with `patches` seeded patches of grime (radius
     * `minRadius`–`maxRadius`, shares of the back's width). The towel covers
     * the cells within `towelRadius` of the finger; a grimy cell comes clean
     * after `passes` passes of it (each time the towel comes onto it). The game
     * ends when it's all clean, or after `durationMs`. Score: the share cleaned.
     * Since mini-games 4 ticket 01: 6 patches (4) and 4 passes (3), still 12 s.
     */
    scrub: {
      cols: 10,
      rows: 8,
      patches: 6,
      minRadius: 0.12,
      maxRadius: 0.2,
      towelRadius: 0.09,
      passes: 4,
      durationMs: 12_000,
    },
    /**
     * Gyoza pan, Cook's game (mini-games 3 ticket 02): `count` gyoza go into the
     * pan one after another, a seeded gap between `minGapMs` and `maxGapMs`
     * apart; each turns golden after its own seeded time between `goldenMs`
     * and ×`spread`, stays golden for `windowMs`, then burns. Since mini-games 4
     * ticket 01: 8 gyoza (6), irregular gaps (0.9 s), golden for 0.7 s (1.1 s),
     * the golden moments spread wider (×2.4, ×1.8). A tap
     * while golden takes it off right; too early or burnt is a miss. Score: the
     * share taken off golden.
     */
    gyoza: {
      count: 8,
      minGapMs: 500,
      maxGapMs: 1_300,
      goldenMs: 3_000,
      spread: 2.4,
      windowMs: 700,
    },
    /**
     * Swat the mosquito, Nap's game (mini-games 3 ticket 01): `rounds` times a
     * mosquito flies in along `waypoints` seeded points and bites his face at
     * the end; the first flight takes `firstMs`, the last `lastMs`. A tap within
     * `hitRadius` (a share of the play area's width) swats it; the next comes
     * `gapMs` later. Score: the share swatted.
     */
    mosquito: {
      rounds: 6,
      waypoints: 4,
      firstMs: 2_600,
      lastMs: 1_600,
      gapMs: 500,
      hitRadius: 0.1,
    },
    /**
     * Sort the trash, Hustle's game (mini-games 2 ticket 03): `items` cans and
     * bottles drop one at a time; each must be sorted before it lands, which
     * takes `firstMs` for the first and speeds up to `lastMs` for the last. The
     * next drops as soon as one is sorted. Score: the share sorted right.
     * Since mini-games 4 ticket 03: 20 items (16), `odd` of them a shoe or a
     * newspaper to let fall (none before item `oddFrom`, counted from 0), and
     * falls down to 0.5 s (0.75 s).
     */
    trash: {
      items: 20,
      odd: 2,
      oddFrom: 3,
      firstMs: 1_600,
      lastMs: 500,
    },
    cram: {
      length: 5,
      flashMs: 750,
      gapMs: 250,
    },
  },

  /**
   * Careers (careers ticket 01): he graduates `afterDays` days after the day
   * he was born, at `time` (minutes after local midnight, his time zone),
   * and how he was raised decides what he becomes. Checked in order: 4+ care
   * mistakes (`dropoutMistakes`) make a Dropout; then the first career in
   * `leads` whose stats are the ones leading (a single stat leads when it's
   * `leadMargin` above the next; two lead together when both are that far
   * above the third); with no lead, the balanced ending. Numbers to retune
   * in the later balance pass.
   */
  careers: {
    afterDays: 28,
    time: 10 * 60,
    leadMargin: 10,
    dropoutMistakes: 4,
    leads: {
      yakuza: ['power', 'rep'],
      salaryman: ['smarts'],
      gangBoss: ['rep'],
      bosozoku: ['guts'],
      proFighter: ['power'],
    },
  },

  /** A vital crossing below this reports `vitalLow` (the badge's red dot uses the same line). */
  lowVital: 25,
  /**
   * Weather (weather and seasons ticket 01): worked out from the local date,
   * the same for everyone in a time zone. The day has four blocks, starting at
   * these local hours (night, morning, afternoon, evening). Each block keeps
   * the weather of the one before with `keepChance` (if the season allows it),
   * else draws from its season's odds; a chain is looked back at most
   * `lookBack` blocks, so it stays quick and pure. Seasons are Japan's, by
   * month (1–12): snow only in winter, the rainy season in June.
   */
  weather: {
    blockStarts: [0, 6, 12, 18],
    /**
     * What the weather does to a stance's gain (ticket 02): the weather when it
     * starts holds for the whole stance, played or not; the cost never changes.
     */
    effects: {
      clear: { train: 1.1 },
      cloudy: {},
      rain: { train: 0.8, squat: 0.8, sento: 1.2 },
      snow: { train: 0.8, sento: 1.2 },
    },
    /** How often passers-by come, against a clear day (ticket 04): half as often in rain and snow. */
    passersBy: { clear: 1, cloudy: 1, rain: 0.5, snow: 0.5 },
    keepChance: 0.6,
    lookBack: 6,
    seasons: {
      winter: { months: [12, 1, 2], odds: { clear: 0.45, cloudy: 0.3, rain: 0.1, snow: 0.15 } },
      spring: { months: [3, 4, 5], odds: { clear: 0.45, cloudy: 0.3, rain: 0.25, snow: 0 } },
      rainy: { months: [6], odds: { clear: 0.2, cloudy: 0.3, rain: 0.5, snow: 0 } },
      summer: { months: [7, 8], odds: { clear: 0.6, cloudy: 0.2, rain: 0.2, snow: 0 } },
      autumn: { months: [9, 10, 11], odds: { clear: 0.45, cloudy: 0.3, rain: 0.25, snow: 0 } },
    },
  },

  /** Inclusive bounds per kind of stat. */
  bounds: {
    vital: { min: 0, max: 100 },
    growth: { min: 0, max: 100 },
    yen: { min: 0, max: Number.MAX_SAFE_INTEGER },
  },
} as const

export type Balance = typeof balance

/**
 * A stance's gain and cost per duration, from its 30-min totals. The scale
 * (chore *Retune Cook and long stances*, Jérémy 2026-12-28) makes a 2 h run
 * worth about as much as eight 15-min ones (3× against 3.2×), so a long run
 * covers time away without losing out. `gains` overrides a duration's gain.
 */
function totals(gain: number, cost: number, gains: Partial<Record<'15m' | '2h', number>> = {}) {
  const scale = { '15m': 0.4, '30m': 1, '2h': 3 } as const
  return {
    '15m': { gain: gains['15m'] ?? gain * scale['15m'], cost: cost * scale['15m'] },
    '30m': { gain: gain * scale['30m'], cost: cost * scale['30m'] },
    '2h': { gain: gains['2h'] ?? gain * scale['2h'], cost: cost * scale['2h'] },
  }
}

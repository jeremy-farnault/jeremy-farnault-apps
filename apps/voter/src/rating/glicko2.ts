/**
 * Glicko-2 (Glickman, "Example of the Glicko-2 system", 2013). Each vote is a rating period
 * of one game: the winner scores 1 against the loser, the loser 0.
 */

export interface Rating {
  rating: number;
  deviation: number;
  volatility: number;
}

export interface GameResult {
  opponent: Rating;
  score: 0 | 0.5 | 1;
  /**
   * How much the game counts, 0–1 (default 1): down-weighted votes move ratings less. Each
   * game's share of the variance and improvement sums is scaled by it.
   */
  weight?: number;
}

export const INITIAL_RATING: Rating = { rating: 1500, deviation: 350, volatility: 0.06 };

/** Constrains volatility changes. Glickman suggests 0.3–1.2. */
const TAU = 0.5;
const SCALE = 173.7178;
const EPSILON = 0.000001;

function g(phi: number): number {
  return 1 / Math.sqrt(1 + (3 * phi * phi) / (Math.PI * Math.PI));
}

function expected(mu: number, muJ: number, phiJ: number): number {
  return 1 / (1 + Math.exp(-g(phiJ) * (mu - muJ)));
}

/** A player's rating after one rating period's games. */
export function rate(player: Rating, games: GameResult[]): Rating {
  const mu = (player.rating - 1500) / SCALE;
  const phi = player.deviation / SCALE;
  const sigma = player.volatility;

  const played = games.filter((game) => (game.weight ?? 1) > 0);
  if (played.length === 0) {
    const grown = Math.sqrt(phi * phi + sigma * sigma);
    return { ...player, deviation: grown * SCALE };
  }

  let vInverse = 0;
  let improvement = 0;
  for (const { opponent, score, weight = 1 } of played) {
    const muJ = (opponent.rating - 1500) / SCALE;
    const phiJ = opponent.deviation / SCALE;
    const e = expected(mu, muJ, phiJ);
    vInverse += weight * g(phiJ) ** 2 * e * (1 - e);
    improvement += weight * g(phiJ) * (score - e);
  }
  const v = 1 / vInverse;
  const delta = v * improvement;

  const newSigma = newVolatility(phi, sigma, v, delta);
  const phiStar = Math.sqrt(phi * phi + newSigma * newSigma);
  const newPhi = 1 / Math.sqrt(1 / (phiStar * phiStar) + 1 / v);
  const newMu = mu + newPhi * newPhi * improvement;

  return { rating: newMu * SCALE + 1500, deviation: newPhi * SCALE, volatility: newSigma };
}

/** Step 5 of the paper: the Illinois algorithm on f(x) = 0. */
function newVolatility(phi: number, sigma: number, v: number, delta: number): number {
  const a = Math.log(sigma * sigma);
  const f = (x: number) => {
    const ex = Math.exp(x);
    const d = phi * phi + v + ex;
    return (ex * (delta * delta - phi * phi - v - ex)) / (2 * d * d) - (x - a) / (TAU * TAU);
  };

  let A = a;
  let B: number;
  if (delta * delta > phi * phi + v) {
    B = Math.log(delta * delta - phi * phi - v);
  } else {
    let k = 1;
    while (f(a - k * TAU) < 0) k++;
    B = a - k * TAU;
  }

  let fA = f(A);
  let fB = f(B);
  while (Math.abs(B - A) > EPSILON) {
    const C = A + ((A - B) * fA) / (fB - fA);
    const fC = f(C);
    if (fC * fB <= 0) {
      A = B;
      fA = fB;
    } else {
      fA = fA / 2;
    }
    B = C;
    fB = fC;
  }
  return Math.exp(A / 2);
}

/**
 * Both sides of one vote, rated against each other's rating before the vote. A vote with no
 * weight changes nothing.
 */
export function rateVote(
  winner: Rating,
  loser: Rating,
  weight = 1
): { winner: Rating; loser: Rating } {
  if (weight <= 0) return { winner, loser };
  return {
    winner: rate(winner, [{ opponent: loser, score: 1, weight }]),
    loser: rate(loser, [{ opponent: winner, score: 0, weight }]),
  };
}

// A small seeded generator (mulberry32): the same seed always gives the same rolls, so an
// action's outcome is fixed when it starts and can be replayed in tests.
export type Rng = () => number;

export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A fresh seed for a new action. The only impure call: the client makes it once, at the start.
export function newSeed(): number {
  return Math.floor(Math.random() * 4294967296);
}

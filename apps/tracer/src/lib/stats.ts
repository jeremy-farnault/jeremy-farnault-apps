// Full bar (100) → empty (0) over 24 real-world hours
export const DECAY_RATE = 100 / (24 * 3600);

// Persistent trainable attributes any actor (player or future NPC) can carry.
export type Attributes = {
  knowledge: number;
  vigor: number;
  might: number;
};

// Depleting resources on an actor. Only hunger and thirst decay automatically
// over time; health and shield are affected by other systems (combat) and
// restored by Rest.
export type Vitals = {
  health: number;
  hunger: number;
  thirst: number;
  // Extra buffer HP on top of health. Effective max is always the current
  // `vigor` attribute — no independent stored max.
  shield: number;
};

export type CharacterStats = Attributes &
  Vitals & {
    money: number;
    lastComputedAt: number; // wall timestamp
  };

export function defaultStats(): CharacterStats {
  return {
    health: 100,
    hunger: 100,
    thirst: 100,
    shield: 0,
    knowledge: 0,
    vigor: 0,
    might: 5,
    money: 5000,
    lastComputedAt: Date.now(),
  };
}

export function applyDecay(stats: CharacterStats): CharacterStats {
  const elapsed = (Date.now() - stats.lastComputedAt) / 1000;
  const decayed = elapsed * DECAY_RATE;
  return {
    ...stats,
    hunger: Math.max(0, stats.hunger - decayed),
    thirst: Math.max(0, stats.thirst - decayed),
    lastComputedAt: Date.now(),
  };
}

// Increment an attribute by `delta`, clamped to [0, 100] and rounded to int.
// Returns a new CharacterStats; immutable, matches applyDecay's pattern.
export function pumpAttribute<S extends Attributes>(
  stats: S,
  name: keyof Attributes,
  delta: number
): S {
  const next = Math.max(0, Math.min(100, Math.round(stats[name] + delta)));
  return { ...stats, [name]: next };
}

// The vitals and attributes that actions change, without the decay clock.
export type ActorStats = Omit<CharacterStats, "lastComputedAt">;

// Eating and drinking: hunger and thirst, each capped at 100.
export function restoreVitals<S extends ActorStats>(stats: S, hunger: number, thirst: number): S {
  return {
    ...stats,
    hunger: Math.min(100, stats.hunger + hunger),
    thirst: Math.min(100, stats.thirst + thirst),
  };
}

// Resting: the shield fills up to the current vigor, health up to 100.
export function restVitals<S extends ActorStats>(stats: S, shield: number, health: number): S {
  return {
    ...stats,
    shield: Math.min(stats.vigor, stats.shield + shield),
    health: Math.min(100, stats.health + health),
  };
}

// Damage takes the shield first, then health, which stops at 0.
export function applyDamage<S extends ActorStats>(stats: S, amount: number): S {
  const shieldDamage = Math.min(stats.shield, amount);
  return {
    ...stats,
    shield: stats.shield - shieldDamage,
    health: Math.max(0, stats.health - (amount - shieldDamage)),
  };
}

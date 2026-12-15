"use client";

import {
  applyDamage,
  applyDecay,
  defaultStats,
  pumpAttribute,
  restVitals,
  restoreVitals,
} from "@/lib/stats";
import type { Attributes, CharacterStats } from "@/lib/stats";
import { create } from "zustand";
import { persist } from "zustand/middleware";

type CharacterState = CharacterStats & {
  spendMoney: (amount: number) => boolean;
  earnMoney: (amount: number) => void;
  restoreStats: (hunger: number, thirst: number) => void;
  rest: (shieldAmount: number, healthAmount: number) => void;
  takeDamage: (amount: number) => void;
  gainAttribute: (name: keyof Attributes, delta: number) => void;
  applyDecayTick: () => void;
  reset: () => void;
};

export const useCharacterStore = create<CharacterState>()(
  persist(
    (set, get) => ({
      ...defaultStats(),

      spendMoney: (amount) => {
        const { money } = get();
        if (money < amount) return false;
        set({ money: money - amount });
        return true;
      },

      earnMoney: (amount) => set({ money: get().money + amount }),

      restoreStats: (hunger, thirst) => set(restoreVitals(get(), hunger, thirst)),

      rest: (shieldAmount, healthAmount) => set(restVitals(get(), shieldAmount, healthAmount)),

      takeDamage: (amount) => set(applyDamage(get(), amount)),

      gainAttribute: (name, delta) => set(pumpAttribute(get(), name, delta)),

      applyDecayTick: () => set(applyDecay(get())),

      reset: () => set(defaultStats()),
    }),
    {
      name: "tracer:character-store",
      partialize: (state) => ({
        health: state.health,
        hunger: state.hunger,
        thirst: state.thirst,
        shield: state.shield,
        knowledge: state.knowledge,
        vigor: state.vigor,
        might: state.might,
        money: state.money,
        lastComputedAt: state.lastComputedAt,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) state.applyDecayTick();
      },
    }
  )
);

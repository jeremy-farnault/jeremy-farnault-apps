"use client";

import type { TimedActionState } from "@/lib/action";
import { saveStorage, takeLegacySave } from "@/lib/save";
import { create } from "zustand";
import { persist } from "zustand/middleware";

// The timed action in progress (a meal, a shift, a fight…), if any. Survives a reload:
// the action keeps running on the wall clock while the app is closed.
type ActionStore = {
  action: TimedActionState | null;
  setAction: (action: TimedActionState | null) => void;
};

const KEY = "tracer:action-store";

export const useActionStore = create<ActionStore>()(
  persist(
    (set) => ({
      action: null,
      setAction: (action) => set({ action }),
    }),
    {
      name: KEY,
      version: 1,
      storage: saveStorage<Pick<ActionStore, "action">>(),
      partialize: (s) => ({ action: s.action }),
    }
  )
);

const legacy = takeLegacySave<TimedActionState>("tracer:action", KEY);
if (legacy) useActionStore.setState({ action: legacy });

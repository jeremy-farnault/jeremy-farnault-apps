"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * Saves from an open note without refreshing the page each time: the editor already shows what
 * was typed. The page's server data (the grid behind the panel, the folder you go back to)
 * catches up once, when the note closes and its last save has landed.
 *
 * `schedule` debounces a save; `run` starts one now. A save still waiting when the note closes
 * still runs: closing never drops the last words typed.
 */
export function useSaveThenRefresh() {
  const router = useRouter();
  const state = useRef({
    changed: false,
    closed: false,
    saving: 0,
    timer: null as ReturnType<typeof setTimeout> | null,
  });

  function settle() {
    const s = state.current;
    if (s.closed && s.changed && s.saving === 0 && s.timer === null) {
      s.changed = false;
      router.refresh();
    }
  }

  async function run(save: () => Promise<void>) {
    const s = state.current;
    s.saving++;
    try {
      await save();
      s.changed = true;
    } finally {
      s.saving--;
      settle();
    }
  }

  function schedule(save: () => Promise<void>, ms: number) {
    const s = state.current;
    if (s.timer) clearTimeout(s.timer);
    s.timer = setTimeout(() => {
      s.timer = null;
      void run(save);
    }, ms);
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: settle reads the ref and the stable router at call time
  useEffect(() => {
    // Reset on mount too: Strict Mode unmounts and remounts once in development.
    state.current.closed = false;
    return () => {
      state.current.closed = true;
      settle();
    };
  }, []);

  return { run, schedule };
}

"use client";

import { type TimedActionState, getActionProgress } from "@/lib/action";
import { useActionStore } from "@/stores/action-store";
import { useTravelStore } from "@/stores/travel-store";
import { useEffect, useRef, useState } from "react";

export function useAction(onComplete?: (finalT: number, state: TimedActionState) => void) {
  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const action = useActionStore((s) => s.action);
  const setAction = useActionStore((s) => s.setAction);
  const [t, setT] = useState<number>(() => (action ? getActionProgress(action).t : 0));

  useEffect(() => {
    if (!action) {
      setT(0);
      return;
    }

    function tick(state: TimedActionState) {
      const progress = getActionProgress(state);
      setT(progress.t);
      if (progress.t >= 1) {
        setAction(null);
        onCompleteRef.current?.(1, state);
      }
    }

    tick(action);
    const id = setInterval(() => tick(action), 1000);
    return () => clearInterval(id);
  }, [action, setAction]);

  // `startedAt` can be back-dated (e.g. resolving an offline catch) so the tick
  // fast-forwards a fight that came due while the app was closed.
  function startAction(params: Omit<TimedActionState, "startedAt">, startedAt?: number): boolean {
    if (useTravelStore.getState().travel) return false;
    if (useActionStore.getState().action) return false;
    setAction({ ...params, startedAt: startedAt ?? Date.now() });
    return true;
  }

  function stopAction(): number {
    const current = useActionStore.getState().action;
    if (!current) return 0;
    const { t: finalT } = getActionProgress(current);
    setAction(null);
    onCompleteRef.current?.(finalT, current);
    return finalT;
  }

  return { action, t, startAction, stopAction };
}

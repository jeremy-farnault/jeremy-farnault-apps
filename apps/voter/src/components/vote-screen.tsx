"use client";

import {
  choosePoolAction,
  moreMatchupsAction,
  recordAction,
  reportPhotoAction,
  setLivingOnlyAction,
} from "@/app/actions";
import { useFreshSessionCookie } from "@/lib/fresh-session";
import { photoUrl } from "@/lib/photo-url";
import { verdictMessage } from "@/lib/verdict";
import type { Matchup, ReportReason } from "@/service";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { MatchupView, type Pick } from "./matchup-view";
import { PoolChip } from "./pool-chip";

/** Matchups each pool keeps ready, and the level below which it fetches more. */
const QUEUE_SIZE = 3;
const TOP_UP_BELOW = 2;
/** Retries for a vote whose request failed, with doubling waits from this one (ms). */
const MAX_RETRIES = 4;
const FIRST_RETRY_MS = 500;
/** How long voting pauses after the rate limit, before the held vote is sent again (ms). */
const RATE_LIMIT_PAUSE_MS = 5000;
/** How long the crowd's verdict stays after a vote (ms). */
const VERDICT_MS = 1500;
/** Judged pairs kept per pool to leave out of top-ups: enough to cover votes on their way. */
const JUDGED_KEPT = 50;

type Queues = Record<string, Matchup[]>;

const pairOf = (m: Matchup): [string, string] => [m.left.personId, m.right.personId];
const keyOf = (m: Matchup) => [m.left.personId, m.right.personId].sort().join(":");
const living = (m: Matchup) => !m.left.deceased && !m.right.deceased;

/**
 * The vote screen: the pool picker, 'Living only', and the matchup. Every pool arrives with
 * its own queue, so switching pools or the filter shows a pair at once; the choice is saved
 * in the background. A swipe moves on at once and the vote is sent behind it, retried if it
 * fails (each swipe has its own id, so a resend counts once).
 */
export function VoteScreen({
  pools,
  initialPool,
  initialLivingOnly,
  initialVotes,
  signedIn,
}: {
  pools: { slug: string; name: string; myVotes: number; queue: Matchup[] }[];
  initialPool: string;
  initialLivingOnly: boolean;
  initialVotes: number;
  signedIn: boolean;
}) {
  useFreshSessionCookie(signedIn);
  const [pool, setPool] = useState(initialPool);
  const [livingOnly, setLivingOnly] = useState(initialLivingOnly);
  const [queues, setQueues] = useState<Queues>(() =>
    Object.fromEntries(pools.map((p) => [p.slug, p.queue]))
  );
  // Pools whose pairs ran out for the current filter.
  const [exhausted, setExhausted] = useState<Set<string>>(
    () => new Set(pools.filter((p) => p.queue.length === 0).map((p) => p.slug))
  );
  const [votes, setVotes] = useState(initialVotes);
  // The voter's votes per pool: from YOUR_TOP_MIN_VOTES, the screen offers their own top 10.
  const [poolVotes, setPoolVotes] = useState<Record<string, number>>(() =>
    Object.fromEntries(pools.map((p) => [p.slug, p.myVotes]))
  );
  const [paused, setPaused] = useState(false);
  // The crowd's verdict on the pair just voted on, shown briefly over the next one.
  const [verdict, setVerdict] = useState<{ text: string; id: string } | null>(null);

  const queuesRef = useRef(queues);
  queuesRef.current = queues;
  const livingOnlyRef = useRef(livingOnly);
  livingOnlyRef.current = livingOnly;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  // Pairs judged on this screen, per pool: left out of top-ups until the server has them.
  const judged = useRef<Record<string, [string, string][]>>({});
  const fetching = useRef(new Set<string>());

  const topUp = useCallback(async (slug: string) => {
    if (fetching.current.has(slug)) return;
    fetching.current.add(slug);
    const filter = livingOnlyRef.current;
    try {
      const held = (queuesRef.current[slug] ?? []).map(pairOf);
      const more = await moreMatchupsAction(
        slug,
        filter,
        [...held, ...(judged.current[slug] ?? [])],
        QUEUE_SIZE
      );
      // The filter was turned on while this was on its way: keep only living pairs.
      const fresh = livingOnlyRef.current ? more.filter(living) : more;
      if (more.length === 0 && filter === livingOnlyRef.current) {
        setExhausted((s) => new Set(s).add(slug));
      }
      setQueues((q) => {
        const current = q[slug] ?? [];
        const keys = new Set(current.map(keyOf));
        const merged = [...current, ...fresh.filter((m) => !keys.has(keyOf(m)))];
        return { ...q, [slug]: merged.slice(0, QUEUE_SIZE + 1) };
      });
    } catch {
      // Offline or a server error: the next swipe tries again.
    } finally {
      fetching.current.delete(slug);
    }
  }, []);

  const queue = queues[pool] ?? [];
  const isExhausted = exhausted.has(pool);
  useEffect(() => {
    if (queue.length < TOP_UP_BELOW && !isExhausted) void topUp(pool);
  }, [queue.length, isExhausted, pool, topUp]);

  // Load the photos that could show next: this pool's queue, and every other pool's first pair.
  useEffect(() => {
    const next = [
      ...(queues[pool] ?? []).slice(1),
      ...Object.entries(queues)
        .filter(([slug]) => slug !== pool)
        .flatMap(([, q]) => q.slice(0, 1)),
    ];
    for (const m of next) {
      // The same size the cards load, or the preload is wasted.
      for (const url of [m.left.photo.url, m.right.photo.url]) new Image().src = photoUrl(url, 500);
    }
  }, [queues, pool]);

  const send = useCallback(
    async (matchup: Matchup, side: Pick, clientId: string, attempt = 0): Promise<void> => {
      try {
        const result = await recordAction(matchup, side, clientId);
        if (!result.ok) {
          toast("Slow down a little");
          setPaused(true);
          setTimeout(() => {
            setPaused(false);
            void send(matchup, side, clientId, attempt);
          }, RATE_LIMIT_PAUSE_MS);
        }
      } catch {
        if (attempt >= MAX_RETRIES) return;
        setTimeout(
          () => void send(matchup, side, clientId, attempt + 1),
          FIRST_RETRY_MS * 2 ** attempt
        );
      }
    },
    []
  );

  const pick = (side: Pick) => {
    const current = queuesRef.current[pool]?.[0];
    if (!current || pausedRef.current) return;
    // One id per swipe: if the request is sent again, the vote still counts once.
    const clientId = crypto.randomUUID();
    judged.current[pool] = [...(judged.current[pool] ?? []), pairOf(current)].slice(-JUDGED_KEPT);
    setQueues((q) => ({ ...q, [pool]: (q[pool] ?? []).slice(1) }));
    if (side !== "skip") {
      setVotes((n) => n + 1);
      setPoolVotes((v) => ({ ...v, [pool]: (v[pool] ?? 0) + 1 }));
      setVerdict({ text: verdictMessage(current, side), id: clientId });
      setTimeout(() => setVerdict((v) => (v?.id === clientId ? null : v)), VERDICT_MS);
    } else setVerdict(null);
    void send(current, side, clientId);
  };

  const report = (photoId: string, reason: ReportReason) => {
    // The reporter never sees that photo again, in any pool.
    // A pair showing it is dropped; elsewhere it leaves the person's photo sheet.
    const shows = (m: Matchup) => m.left.photo.id === photoId || m.right.photo.id === photoId;
    const without = (side: Matchup["left"]) => ({
      ...side,
      photos: side.photos.filter((p) => p.id !== photoId),
    });
    setQueues((q) =>
      Object.fromEntries(
        Object.entries(q).map(([slug, list]) => [
          slug,
          list
            .filter((m) => !shows(m))
            .map((m) => ({ ...m, left: without(m.left), right: without(m.right) })),
        ])
      )
    );
    toast.success("Thanks, we'll take a look");
    void reportPhotoAction(photoId, reason);
  };

  const choosePool = (slug: string) => {
    if (slug === pool) return;
    setPool(slug);
    void choosePoolAction(slug).catch(() => {});
  };

  const toggleLiving = (next: boolean) => {
    setLivingOnly(next);
    if (next) {
      // Living pairs already queued stay; top-ups fill the rest.
      setQueues((q) =>
        Object.fromEntries(Object.entries(q).map(([slug, list]) => [slug, list.filter(living)]))
      );
    } else {
      // Every pair valid with the filter is valid without it: keep the queues, and let pools
      // that ran out look again, now with everyone.
      setExhausted(new Set());
    }
    void setLivingOnlyAction(next).catch(() => {});
  };

  return (
    <>
      <PoolChip
        pools={pools}
        current={pool}
        livingOnly={livingOnly}
        onChoose={choosePool}
        onLivingOnly={toggleLiving}
      />
      <MatchupView
        matchup={queue[0]}
        exhausted={isExhausted}
        paused={paused}
        votes={votes}
        poolSlug={pool}
        poolVotes={poolVotes[pool] ?? 0}
        verdict={verdict}
        onPick={pick}
        onReport={report}
      />
    </>
  );
}

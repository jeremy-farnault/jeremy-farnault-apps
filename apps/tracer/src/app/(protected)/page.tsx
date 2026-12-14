"use client";

import dynamic from "next/dynamic";

// The game reads saved state from local storage and the clock, and the map needs the browser:
// it renders in the browser only, so server and client never disagree on the first render.
const Game = dynamic(() => import("@/components/game").then((m) => m.Game), {
  ssr: false,
  loading: () => <div className="w-full h-screen" />,
});

export default function GamePage() {
  return <Game />;
}

/**
 * A person's position in a pool over time, one point per daily snapshot. Inline SVG, rank 1
 * at the top. Nothing until there are two points.
 */
export function RankChart({ history }: { history: { date: string; position: number }[] }) {
  if (history.length < 2) return null;
  const width = 300;
  const height = 64;
  const pad = 6;
  const positions = history.map((h) => h.position);
  const best = Math.min(...positions);
  const worst = Math.max(...positions);
  const span = Math.max(worst - best, 1);
  const x = (i: number) => pad + (i / (history.length - 1)) * (width - 2 * pad);
  const y = (p: number) => pad + ((p - best) / span) * (height - 2 * pad);
  const points = history.map((h, i) => `${x(i).toFixed(1)},${y(h.position).toFixed(1)}`);
  const last = history[history.length - 1];
  const first = history[0];

  return (
    <figure className="flex flex-col gap-1">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-16 w-full overflow-visible"
        role="img"
        aria-label={`Rank from #${first?.position} on ${first?.date} to #${last?.position} on ${last?.date}`}
      >
        <polyline
          points={points.join(" ")}
          fill="none"
          stroke="var(--primary)"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
        {last && (
          <circle
            cx={x(history.length - 1)}
            cy={y(last.position)}
            r="4"
            fill="var(--primary)"
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>
      <figcaption className="flex justify-between text-[10px] text-(--text-subtle)">
        <span>
          {first?.date} · #{first?.position}
        </span>
        <span>
          #{best} best · now #{last?.position}
        </span>
      </figcaption>
    </figure>
  );
}

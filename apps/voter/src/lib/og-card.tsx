import { ImageResponse } from "next/og";
import { photoUrl } from "./photo-url";

/** The size link previews are shown at (Open Graph's 1.91:1). */
export const OG_SIZE = { width: 1200, height: 630 };

const CORAL = "#e8604c";
const INK = "#1b1b1f";

/**
 * A photo as a data URL, so a slow or refused image leaves a blank tile instead of failing
 * the whole card. Only JPEG and PNG: the image renderer reads nothing else.
 */
export async function loadPhoto(url: string | null | undefined): Promise<string | null> {
  if (!url) return null;
  try {
    const response = await fetch(photoUrl(url, 500), {
      signal: AbortSignal.timeout(5000),
      headers: { "User-Agent": "Voter/1.0 (link previews; +https://voter.jeremyfarnault.com)" },
    });
    const type = response.headers.get("content-type") ?? "";
    if (!response.ok || !/image\/(jpeg|png)/.test(type)) return null;
    const bytes = Buffer.from(await response.arrayBuffer());
    return `data:${type.split(";")[0]};base64,${bytes.toString("base64")}`;
  } catch {
    return null;
  }
}

/** Cached by browsers for an hour and by Vercel's CDN for a day, refreshed in the background. */
function respond(element: React.ReactElement) {
  return new ImageResponse(element, {
    ...OG_SIZE,
    headers: {
      "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
    },
  });
}

function Brand() {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      <div
        style={{
          display: "flex",
          background: CORAL,
          color: "white",
          borderRadius: 18,
          padding: "10px 22px",
          fontSize: 34,
          fontWeight: 700,
        }}
      >
        Voter
      </div>
    </div>
  );
}

function Tile({
  src,
  width,
  height,
  label,
  radius = 28,
}: {
  src: string | null;
  width: number;
  height: number;
  label?: string;
  radius?: number;
}) {
  return (
    <div
      style={{
        display: "flex",
        position: "relative",
        width,
        height,
        borderRadius: radius,
        overflow: "hidden",
        background: "#2a2a30",
      }}
    >
      {src && (
        // biome-ignore lint/a11y/useAltText: rendered to an image, never read as HTML.
        <img src={src} width={width} height={height} style={{ objectFit: "cover" }} />
      )}
      {label && (
        <div
          style={{
            display: "flex",
            position: "absolute",
            top: 16,
            left: 16,
            width: 52,
            height: 52,
            borderRadius: 26,
            background: label === "1" ? CORAL : "white",
            color: label === "1" ? "white" : INK,
            alignItems: "center",
            justifyContent: "center",
            fontSize: 28,
            fontWeight: 700,
          }}
        >
          {label}
        </div>
      )}
    </div>
  );
}

/** A person: their photo, name and best rank (or just the name before they have one). */
export async function personCard(p: {
  name: string;
  photoUrl: string | null;
  headline: string | null;
}) {
  const photo = await loadPhoto(p.photoUrl);
  return respond(
    <div style={{ display: "flex", width: "100%", height: "100%", background: "#f7f4f2" }}>
      <Tile src={photo} width={472} height={630} radius={0} />
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 64px",
          flex: 1,
        }}
      >
        <Brand />
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div
            style={{ display: "flex", fontSize: 76, fontWeight: 700, color: INK, lineHeight: 1.05 }}
          >
            {p.name}
          </div>
          {p.headline && (
            <div style={{ display: "flex", fontSize: 44, fontWeight: 700, color: CORAL }}>
              {p.headline}
            </div>
          )}
        </div>
        <div style={{ display: "flex", fontSize: 28, color: "#6b6460" }}>
          Who's better looking? Vote on voter.jeremyfarnault.com
        </div>
      </div>
    </div>
  );
}

/**
 * Three photos with a title: a leaderboard's podium (first in the middle, raised) or a shared
 * top 10's first three.
 */
export async function threeCard(c: {
  title: string;
  subtitle: string;
  people: { name: string; photoUrl: string | null }[];
}) {
  const photos = await Promise.all(c.people.slice(0, 3).map((p) => loadPhoto(p.photoUrl)));
  // Podium order: 2nd, 1st, 3rd.
  const order = [1, 0, 2].filter((i) => i < photos.length);
  return respond(
    <div
      style={{
        display: "flex",
        width: "100%",
        height: "100%",
        background: "#0c0c0e",
        padding: "48px 56px",
        gap: 48,
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: 430,
        }}
      >
        <Brand />
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div
            style={{
              display: "flex",
              fontSize: 60,
              fontWeight: 700,
              color: "white",
              lineHeight: 1.05,
            }}
          >
            {c.title}
          </div>
          <div style={{ display: "flex", fontSize: 30, color: "#b9b3af" }}>{c.subtitle}</div>
        </div>
        <div style={{ display: "flex", fontSize: 26, color: "#8a8480" }}>
          voter.jeremyfarnault.com
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 18, flex: 1 }}>
        {order.map((i) => (
          <Tile
            key={i}
            src={photos[i] ?? null}
            width={196}
            height={i === 0 ? 534 : i === 1 ? 460 : 420}
            label={String(i + 1)}
          />
        ))}
      </div>
    </div>
  );
}

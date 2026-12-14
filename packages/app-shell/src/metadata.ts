import type { Metadata, Viewport } from "next";

/** The iOS launch screens in each app's public/icons/splash, by device. */
const SPLASH_SCREENS: [file: string, width: number, height: number, ratio: number][] = [
  ["640x1136", 320, 568, 2],
  ["750x1334", 375, 667, 2],
  ["1125x2436", 375, 812, 3],
  ["828x1792", 414, 896, 2],
  ["1242x2688", 414, 896, 3],
  ["1080x2340", 360, 780, 3],
  ["1170x2532", 390, 844, 3],
  ["1284x2778", 428, 926, 3],
  ["1179x2556", 393, 852, 3],
  ["1290x2796", 430, 932, 3],
];

interface AppMetadataOptions {
  name: string;
  description: string;
  /** Installable as an app (manifest and iOS launch screens). Tracer isn't. */
  installable?: boolean;
}

/** An app's page metadata: title, icons and, when installable, its manifest. */
export function appMetadata({
  name,
  description,
  installable = true,
}: AppMetadataOptions): Metadata {
  const icons = { icon: "/favicon.png", apple: "/icons/icon-192x192.png" };
  if (!installable) return { title: name, description, icons };
  return {
    title: name,
    description,
    manifest: "/manifest.json",
    icons,
    appleWebApp: {
      capable: true,
      statusBarStyle: "default",
      title: name,
      startupImage: SPLASH_SCREENS.map(([file, width, height, ratio]) => ({
        url: `/icons/splash/splash-${file}.png`,
        media: `(device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait)`,
      })),
    },
  };
}

/** The browser bar in the app's colour (light mode) or the dark surface. */
export function appViewport(lightColor: string, { cover = true } = {}): Viewport {
  return {
    themeColor: [
      { media: "(prefers-color-scheme: light)", color: lightColor },
      { media: "(prefers-color-scheme: dark)", color: "#28282a" },
    ],
    ...(cover ? { viewportFit: "cover" as const } : {}),
  };
}

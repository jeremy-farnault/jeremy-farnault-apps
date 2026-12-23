import type { Icon } from "@phosphor-icons/react";
// Import the icon components from the SSR-safe entry so this registry can be
// imported from React Server Components (the main barrel uses createContext,
// which is client-only and crashes in RSC).
import {
  ApertureIcon,
  AtomIcon,
  BarbellIcon,
  BarcodeIcon,
  ChecksIcon,
  CoinsIcon,
  FireIcon,
  KanbanIcon,
  MapPinIcon,
  MapTrifoldIcon,
  NotepadIcon,
  PillIcon,
  RankingIcon,
  RobotIcon,
  StackIcon,
} from "@phosphor-icons/react/dist/ssr";

/**
 * A user's access level, from most to least. Gated apps open only to their minimum role and
 * above. The role itself lives on the user (see @jf/auth/access); it's declared here because
 * the app registry, which @jf/auth already reads, is where apps name their gate.
 */
export const ROLES = ["admin", "approved", "basic"] as const;
export type Role = (typeof ROLES)[number];

/** Whether `role` reaches `minRole`: admin ≥ approved ≥ basic. */
export function hasRole(role: Role, minRole: Role): boolean {
  return ROLES.indexOf(role) <= ROLES.indexOf(minRole);
}

/** Whether an app is locked for a viewer: it has a gate their role doesn't reach. */
export function isLockedFor(app: Pick<AppDefinition, "gate">, role: Role): boolean {
  return app.gate !== undefined && !hasRole(role, app.gate.minRole);
}

/** An app that costs money per user opens only to `minRole` and above. */
export interface AppGate {
  minRole: Role;
  /** Why the app is gated, shown on its lock page. One short sentence. */
  reason: string;
}

export interface AppDefinition {
  id: string;
  name: string;
  icon: Icon;
  href: string;
  /**
   * The app's palette token, e.g. "--magenta-600". Each accent belongs to one app: check the
   * list below before picking one for a new app.
   */
  accentColor?: string;
  gate?: AppGate;
}

export const apps: AppDefinition[] = [
  {
    id: "aider",
    name: "Aider",
    icon: RobotIcon,
    href: process.env.NEXT_PUBLIC_AIDER_URL ?? "#",
    accentColor: "--green-600",
    gate: { minRole: "approved", reason: "Aider runs on a small home server." },
  },
  {
    id: "classer",
    name: "Classer",
    icon: RankingIcon,
    href: process.env.NEXT_PUBLIC_CLASSER_URL ?? "#",
    accentColor: "--green-400",
    gate: { minRole: "approved", reason: "Classer stores photos." },
  },
  {
    id: "doser",
    name: "Doser",
    icon: PillIcon,
    href: process.env.NEXT_PUBLIC_DOSER_URL ?? "#",
    accentColor: "--yellow-600",
  },
  {
    id: "exposer",
    name: "Exposer",
    icon: ApertureIcon,
    href: process.env.NEXT_PUBLIC_EXPOSER_URL ?? "#",
    accentColor: "--purple-600",
    gate: { minRole: "approved", reason: "Exposer stores photos." },
  },
  {
    id: "financer",
    name: "Financer",
    icon: CoinsIcon,
    href: process.env.NEXT_PUBLIC_FINANCER_URL ?? "#",
    accentColor: "--purple-400",
  },
  {
    id: "gainer",
    name: "Gainer",
    icon: BarbellIcon,
    href: process.env.NEXT_PUBLIC_GAINER_URL ?? "#",
    accentColor: "--red-400",
  },
  {
    id: "journaler",
    name: "Journaler",
    icon: StackIcon,
    href: process.env.NEXT_PUBLIC_JOURNALER_URL ?? "#",
    accentColor: "--teal-400",
    gate: { minRole: "approved", reason: "Journaler stores photos." },
  },
  {
    id: "noter",
    name: "Noter",
    icon: NotepadIcon,
    href: process.env.NEXT_PUBLIC_NOTER_URL ?? "#",
    accentColor: "--magenta-400",
  },
  {
    id: "organiser",
    name: "Organiser",
    icon: KanbanIcon,
    href: process.env.NEXT_PUBLIC_ORGANISER_URL ?? "#",
    accentColor: "--blue-600",
  },
  {
    id: "placer",
    name: "Placer",
    icon: MapPinIcon,
    href: process.env.NEXT_PUBLIC_PLACER_URL ?? "#",
    accentColor: "--blue-400",
    gate: { minRole: "approved", reason: "Placer stores photos." },
  },
  {
    id: "routiner",
    name: "Routiner",
    icon: ChecksIcon,
    href: process.env.NEXT_PUBLIC_ROUTINER_URL ?? "#",
    accentColor: "--yellow-400",
  },
  {
    id: "scanner",
    name: "Scanner",
    icon: BarcodeIcon,
    href: process.env.NEXT_PUBLIC_SCANNER_URL ?? "#",
    accentColor: "--magenta-600",
    gate: {
      minRole: "approved",
      reason: "Scanner stores product images and checks shop prices on a schedule.",
    },
  },
  {
    id: "tracer",
    name: "Tracer",
    icon: MapTrifoldIcon,
    href: process.env.NEXT_PUBLIC_TRACER_URL ?? "#",
    accentColor: "--red-600",
    gate: { minRole: "approved", reason: "Tracer uses a paid map service." },
  },
  {
    id: "unifier",
    name: "Unifier",
    icon: AtomIcon,
    href: process.env.NEXT_PUBLIC_UNIFIER_URL ?? "#",
    accentColor: "--teal-600",
    gate: { minRole: "approved", reason: "Unifier stores photos." },
  },
  {
    id: "voter",
    name: "Voter",
    icon: FireIcon,
    href: process.env.NEXT_PUBLIC_VOTER_URL ?? "#",
    accentColor: "--coral-600",
  },
];

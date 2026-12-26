import type { SessionSnapshot } from "./db";

// The auth gate's reading of a session check. Its own fetch, not Better Auth's `useSession`:
// that one forgets the session on a network error after a reload, which would sign Jérémy out
// of his own notes whenever he's offline. Only an answer from the server can sign out.

export type ProbeResult =
  | { kind: "signed-in"; snapshot: SessionSnapshot }
  /** The server answered: nobody is signed in (a null session or a 401). */
  | { kind: "rejected" }
  /** No answer worth acting on (offline, a 5xx, a broken body): keep what the device knows. */
  | { kind: "unreachable" };

type SessionBody = {
  user?: {
    id?: unknown;
    email?: unknown;
    name?: unknown;
    image?: unknown;
    role?: unknown;
  };
} | null;

const text = (value: unknown) => (typeof value === "string" ? value : null);

/** What a session check's response means. `null` stands for a fetch that threw. */
export async function readProbe(response: Response | null): Promise<ProbeResult> {
  if (!response) return { kind: "unreachable" };
  if (response.status === 401) return { kind: "rejected" };
  if (!response.ok) return { kind: "unreachable" };
  let body: SessionBody;
  try {
    body = (await response.json()) as SessionBody;
  } catch {
    return { kind: "unreachable" };
  }
  if (body === null) return { kind: "rejected" };
  const id = text(body.user?.id);
  const email = text(body.user?.email);
  if (!id || !email) return { kind: "unreachable" };
  return {
    kind: "signed-in",
    snapshot: {
      user: {
        id,
        email,
        name: text(body.user?.name),
        image: text(body.user?.image),
        role: text(body.user?.role),
      },
    },
  };
}

/** The session check, on Noter's own origin (no CORS), never from a cache. */
export async function probeSession(): Promise<ProbeResult> {
  if (typeof navigator !== "undefined" && !navigator.onLine) return { kind: "unreachable" };
  const response = await fetch("/api/auth/get-session", {
    cache: "no-store",
    credentials: "same-origin",
  }).catch(() => null);
  return readProbe(response);
}

/** The sign-in page, coming back to where the visitor was. */
export function signInHref(authUrl: string, here: string): string {
  return `${authUrl}/login?redirect=${encodeURIComponent(here)}`;
}

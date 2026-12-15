import { createHash, createHmac, timingSafeEqual } from "node:crypto";

// Aider signs each chat request to the broker with the shared secret instead of sending it.
// The signature covers the user, the time and the exact body, so a request seen in transit
// can't be turned into one for another user or another question, and goes stale in a minute.
// Server only (node:crypto): imported as `@jf/aider-protocol/sign`.

export const USER_HEADER = "x-aider-user-id";
export const TIMESTAMP_HEADER = "x-aider-timestamp";
export const SIGNATURE_HEADER = "x-aider-signature";

/** How far a request's timestamp may be from the broker's clock, either way. */
export const MAX_SKEW_MS = 60_000;

function payload(userId: string, timestamp: string, body: string): string {
  const bodyHash = createHash("sha256").update(body).digest("hex");
  return `${timestamp}\n${userId}\n${bodyHash}`;
}

function sign(secret: string, userId: string, timestamp: string, body: string): string {
  return createHmac("sha256", secret)
    .update(payload(userId, timestamp, body))
    .digest("hex");
}

/** The headers that carry the user and prove the request comes from Aider. */
export function signedHeaders(
  secret: string,
  userId: string,
  body: string,
  now: number = Date.now()
): Record<string, string> {
  const timestamp = String(now);
  return {
    [USER_HEADER]: userId,
    [TIMESTAMP_HEADER]: timestamp,
    [SIGNATURE_HEADER]: sign(secret, userId, timestamp, body),
  };
}

/** The signed user id, or null when the signature is missing, wrong or stale. */
export function verifySignedRequest(
  secret: string,
  headers: {
    userId?: string | undefined;
    timestamp?: string | undefined;
    signature?: string | undefined;
  },
  body: string,
  now: number = Date.now()
): string | null {
  const { userId, timestamp, signature } = headers;
  if (!userId || !timestamp || !signature || !/^\d+$/.test(timestamp)) return null;
  if (Math.abs(now - Number(timestamp)) > MAX_SKEW_MS) return null;
  const expected = Buffer.from(sign(secret, userId, timestamp, body), "hex");
  const provided = Buffer.from(signature, "hex");
  if (provided.length !== expected.length) return null;
  return timingSafeEqual(provided, expected) ? userId : null;
}

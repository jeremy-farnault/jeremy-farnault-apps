import { describe, expect, it } from "vitest";
import { MAX_SKEW_MS, SIGNATURE_HEADER, signedHeaders, verifySignedRequest } from "./sign";

const SECRET = "s3cret";
const BODY = '{"model":"m","messages":[{"role":"user","content":"hi"}]}';
const NOW = 1_800_000_000_000;

function headersFor(userId = "user-1", body = BODY, now = NOW) {
  const h = signedHeaders(SECRET, userId, body, now);
  return {
    userId: h["x-aider-user-id"],
    timestamp: h["x-aider-timestamp"],
    signature: h[SIGNATURE_HEADER],
  };
}

describe("signed broker requests", () => {
  it("verifies a request signed with the same secret, giving its user", () => {
    expect(verifySignedRequest(SECRET, headersFor(), BODY, NOW)).toBe("user-1");
  });

  it("refuses another user, another body, another secret, or no signature", () => {
    expect(
      verifySignedRequest(SECRET, { ...headersFor(), userId: "user-2" }, BODY, NOW)
    ).toBeNull();
    expect(verifySignedRequest(SECRET, headersFor(), `${BODY} `, NOW)).toBeNull();
    expect(verifySignedRequest("other", headersFor(), BODY, NOW)).toBeNull();
    expect(
      verifySignedRequest(SECRET, { ...headersFor(), signature: undefined }, BODY, NOW)
    ).toBeNull();
    expect(verifySignedRequest(SECRET, { ...headersFor(), signature: "zz" }, BODY, NOW)).toBeNull();
  });

  it("refuses a stale or future request", () => {
    const h = headersFor();
    expect(verifySignedRequest(SECRET, h, BODY, NOW + MAX_SKEW_MS)).toBe("user-1");
    expect(verifySignedRequest(SECRET, h, BODY, NOW + MAX_SKEW_MS + 1)).toBeNull();
    expect(verifySignedRequest(SECRET, h, BODY, NOW - MAX_SKEW_MS - 1)).toBeNull();
  });
});

import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@jf/auth", () => ({
  auth: { api: { getSession: vi.fn() } },
}));

import { verifySignedRequest } from "@jf/aider-protocol/sign";
import { auth } from "@jf/auth";
import { GET, POST } from "./route";

const mockedGetSession = vi.mocked(auth.api.getSession);
const originalFetch = global.fetch;

function makeRequest(body?: unknown, method = "POST"): NextRequest {
  return new NextRequest("http://localhost:3015/api/chat", {
    method,
    headers: { "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

function sessionWithUserId(userId: string, role = "approved") {
  return { user: { id: userId, role } } as unknown as Awaited<
    ReturnType<typeof auth.api.getSession>
  >;
}

beforeEach(() => {
  mockedGetSession.mockReset();
  process.env.AIDER_PI_URL = "https://aider-pi.example.com";
  process.env.AIDER_PI_SHARED_SECRET = "test-secret";
});

afterEach(() => {
  global.fetch = originalFetch;
  vi.restoreAllMocks();
});

describe("GET /api/chat", () => {
  it("returns 401 when there is no session", async () => {
    mockedGetSession.mockResolvedValue(null);
    const res = await GET(makeRequest(undefined, "GET"));
    expect(res.status).toBe(401);
  });

  it("returns 403 for a basic user, without contacting the Pi", async () => {
    mockedGetSession.mockResolvedValue(sessionWithUserId("user-1", "basic"));
    global.fetch = vi.fn();
    const res = await GET(makeRequest(undefined, "GET"));
    expect(res.status).toBe(403);
    expect(global.fetch).not.toHaveBeenCalled();
  });
});

describe("POST /api/chat", () => {
  it("returns 401 when there is no session", async () => {
    mockedGetSession.mockResolvedValue(null);
    const res = await POST(
      makeRequest({ model: "fast-model", messages: [{ role: "user", content: "hi" }] })
    );
    expect(res.status).toBe(401);
  });

  it("returns 403 for a basic user, without contacting the Pi", async () => {
    mockedGetSession.mockResolvedValue(sessionWithUserId("user-1", "basic"));
    global.fetch = vi.fn();
    const res = await POST(
      makeRequest({ model: "fast-model", messages: [{ role: "user", content: "hi" }] })
    );
    expect(res.status).toBe(403);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("returns 400 for a malformed body", async () => {
    mockedGetSession.mockResolvedValue(sessionWithUserId("user-1"));
    const res = await POST(makeRequest({ nope: true }));
    expect(res.status).toBe(400);
  });

  it("signs the request for the session's user, never a body-supplied one, and never sends the secret", async () => {
    mockedGetSession.mockResolvedValue(sessionWithUserId("user-1"));
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(new ReadableStream(), { status: 200 }));
    global.fetch = fetchMock as unknown as typeof fetch;

    await POST(
      makeRequest({
        model: "fast-model",
        messages: [{ role: "user", content: "hi" }],
        userId: "attacker-supplied-id",
      })
    );

    expect(fetchMock).toHaveBeenCalledWith(
      "https://aider-pi.example.com/v1/chat",
      expect.objectContaining({ method: "POST" })
    );
    const init = fetchMock.mock.calls[0]?.[1] as { headers: Record<string, string>; body: string };
    expect(JSON.parse(init.body)).toEqual({
      model: "fast-model",
      messages: [{ role: "user", content: "hi" }],
    });
    expect(init.headers["x-aider-user-id"]).toBe("user-1");
    expect(JSON.stringify(init.headers)).not.toContain("test-secret");
    expect(
      verifySignedRequest(
        "test-secret",
        {
          userId: init.headers["x-aider-user-id"],
          timestamp: init.headers["x-aider-timestamp"],
          signature: init.headers["x-aider-signature"],
        },
        init.body
      )
    ).toBe("user-1");
  });

  it("returns 502 when the Pi is unreachable", async () => {
    mockedGetSession.mockResolvedValue(sessionWithUserId("user-1"));
    global.fetch = vi.fn().mockRejectedValue(new Error("network down")) as unknown as typeof fetch;

    const res = await POST(
      makeRequest({ model: "fast-model", messages: [{ role: "user", content: "hi" }] })
    );
    expect(res.status).toBe(502);
  });

  it("streams the Pi's NDJSON response body through unchanged", async () => {
    mockedGetSession.mockResolvedValue(sessionWithUserId("user-1"));
    const upstreamBody = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('{"type":"meta"}\n'));
        controller.close();
      },
    });
    global.fetch = vi.fn().mockResolvedValue(
      new Response(upstreamBody, {
        status: 200,
        headers: { "content-type": "application/x-ndjson" },
      })
    ) as unknown as typeof fetch;

    const res = await POST(
      makeRequest({ model: "fast-model", messages: [{ role: "user", content: "hi" }] })
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/x-ndjson");
    const text = await res.text();
    expect(text).toBe('{"type":"meta"}\n');
  });
});

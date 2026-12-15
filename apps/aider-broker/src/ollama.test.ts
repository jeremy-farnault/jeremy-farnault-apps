import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OllamaError, streamOllamaChat, streamOllamaTurn } from "./ollama";
import type { ToolDefinition } from "./types";

const tools: ToolDefinition[] = [
  {
    type: "function",
    function: { name: "get_workouts_in_range", description: "test", parameters: {} },
  },
];

// An NDJSON body, split across reads where a line break doesn't fall.
function ndjsonResponse(lines: unknown[], ok = true, status = 200): Response {
  const text = lines.map((l) => JSON.stringify(l)).join("\n");
  const mid = Math.floor(text.length / 2);
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(text.slice(0, mid)));
      controller.enqueue(encoder.encode(`${text.slice(mid)}\n`));
      controller.close();
    },
  });
  return { ok, status, body } as unknown as Response;
}

async function collect<T>(gen: AsyncGenerator<T>): Promise<T[]> {
  const out: T[] = [];
  for await (const x of gen) out.push(x);
  return out;
}

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("streamOllamaTurn", () => {
  it("sends one streaming request with the tools attached", async () => {
    vi.mocked(fetch).mockResolvedValue(ndjsonResponse([{ done: true }]));

    await collect(streamOllamaTurn("http://ollama.invalid", "capable-model", [], tools));

    expect(fetch).toHaveBeenCalledWith(
      "http://ollama.invalid/api/chat",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          model: "capable-model",
          messages: [],
          tools,
          stream: true,
          keep_alive: "30m",
        }),
      })
    );
  });

  it("streams the answer when the model calls no tool", async () => {
    vi.mocked(fetch).mockResolvedValue(
      ndjsonResponse([
        { message: { content: "Hel" } },
        { message: { content: "lo" } },
        { message: { content: "" }, done: true },
      ])
    );

    expect(await collect(streamOllamaTurn("http://o", "m", [], tools))).toEqual([
      { type: "content", text: "Hel" },
      { type: "content", text: "lo" },
    ]);
  });

  // Ollama's `arguments` may be an object or a JSON-encoded string: both pass through as they are.
  it("passes tool calls through unmodified", async () => {
    const calls = [
      { function: { name: "get_workouts_in_range", arguments: { start_date: "2026-08-01" } } },
      { function: { name: "get_workouts_in_range", arguments: '{"start_date":"2026-08-01"}' } },
    ];
    vi.mocked(fetch).mockResolvedValue(
      ndjsonResponse([{ message: { content: "", tool_calls: calls }, done: true }])
    );

    expect(await collect(streamOllamaTurn("http://o", "m", [], tools))).toEqual([
      { type: "tool_calls", calls },
    ]);
  });

  it("throws OllamaError on a non-ok response", async () => {
    vi.mocked(fetch).mockResolvedValue(ndjsonResponse([], false, 500));
    await expect(collect(streamOllamaTurn("http://o", "m", [], tools))).rejects.toThrow(
      OllamaError
    );
  });
});

describe("streamOllamaChat", () => {
  it("offers no tools and yields only the text", async () => {
    vi.mocked(fetch).mockResolvedValue(
      ndjsonResponse([{ message: { content: "a" } }, { message: { content: "b" }, done: true }])
    );

    expect(await collect(streamOllamaChat("http://o", "m", []))).toEqual(["a", "b"]);
    const body = JSON.parse(String(vi.mocked(fetch).mock.calls[0]?.[1]?.body));
    expect(body.tools).toBeUndefined();
  });
});

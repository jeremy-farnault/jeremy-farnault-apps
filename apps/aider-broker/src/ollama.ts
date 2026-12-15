import type { ChatMessage, ToolCall, ToolDefinition } from "./types";

export class OllamaError extends Error {}

// Keep a model resident for 30 minutes after each request so repeat prompts to
// the same model skip the (very slow, on Pi hardware) cold load. RAM only fits
// one model at a time, so switching fast<->capable still reloads.
const OLLAMA_KEEP_ALIVE = "30m";

interface OllamaChatLine {
  message?: { content?: string; tool_calls?: ToolCall[] };
  done?: boolean;
}

// What one turn of the model streams: answer text, or the tools it wants called.
export type OllamaChunk =
  | { type: "content"; text: string }
  | { type: "tool_calls"; calls: ToolCall[] };

/**
 * Streams one model turn. With `tools`, the model either answers (content chunks, streamed as
 * they come) or asks for tools (a tool_calls chunk), so a message that needs no tool costs one
 * generation. Ollama versions that don't stream tool calls send the whole turn in one line,
 * which this reads the same way.
 */
export async function* streamOllamaTurn(
  baseUrl: string,
  model: string,
  messages: ChatMessage[],
  tools: ToolDefinition[],
  signal?: AbortSignal
): AsyncGenerator<OllamaChunk> {
  const res = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model,
      messages,
      ...(tools.length > 0 ? { tools } : {}),
      stream: true,
      keep_alive: OLLAMA_KEEP_ALIVE,
    }),
    ...(signal ? { signal } : {}),
  });

  if (!res.ok || !res.body) {
    throw new OllamaError(`Ollama responded ${res.status}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) return;

    buffer += decoder.decode(value, { stream: true });

    let newlineIndex = buffer.indexOf("\n");
    while (newlineIndex >= 0) {
      const line = buffer.slice(0, newlineIndex).trim();
      buffer = buffer.slice(newlineIndex + 1);

      if (line) {
        const parsed = JSON.parse(line) as OllamaChatLine;
        const calls = parsed.message?.tool_calls;
        if (calls && calls.length > 0) yield { type: "tool_calls", calls };
        if (parsed.message?.content) yield { type: "content", text: parsed.message.content };
        if (parsed.done) return;
      }

      newlineIndex = buffer.indexOf("\n");
    }
  }
}

/** Streams a plain answer, with no tools offered: only its text. */
export async function* streamOllamaChat(
  baseUrl: string,
  model: string,
  messages: ChatMessage[],
  signal?: AbortSignal
): AsyncGenerator<string> {
  for await (const chunk of streamOllamaTurn(baseUrl, model, messages, [], signal)) {
    if (chunk.type === "content") yield chunk.text;
  }
}

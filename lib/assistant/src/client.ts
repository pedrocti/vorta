import Anthropic from "@anthropic-ai/sdk";
import { SYSTEM_PROMPT } from "./system-prompt";
import type { ChatMessage, Logger, StreamChunk } from "./types";

const MODEL = "claude-sonnet-4-5-20250929";
const MAX_TOKENS = 1024;

let cachedClient: Anthropic | null = null;

export function hasApiKey(): boolean {
  return !!process.env["ANTHROPIC_API_KEY"];
}

function getClient(): Anthropic {
  if (cachedClient) return cachedClient;
  const apiKey = process.env["ANTHROPIC_API_KEY"];
  if (!apiKey) {
    throw new Error("ANTHROPIC_API_KEY is not set");
  }
  cachedClient = new Anthropic({ apiKey });
  return cachedClient;
}

/**
 * Streams a chat completion. Yields incremental StreamChunk objects.
 * Caller is responsible for translating these into SSE frames.
 */
export async function* streamChat(
  history: ChatMessage[],
  logger?: Logger,
): AsyncGenerator<StreamChunk, void, undefined> {
  if (!hasApiKey()) {
    yield { type: "error", message: "Assistant is not configured. ANTHROPIC_API_KEY is missing." };
    return;
  }

  const client = getClient();

  try {
    const stream = client.messages.stream({
      model: MODEL,
      max_tokens: MAX_TOKENS,
      system: SYSTEM_PROMPT,
      messages: history.map((m) => ({ role: m.role, content: m.content })),
    });

    for await (const event of stream) {
      if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
        yield { type: "text", delta: event.delta.text };
      }
    }

    const final = await stream.finalMessage();
    yield { type: "done", stopReason: final.stop_reason ?? null };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown streaming error";
    logger?.error({ err }, "Assistant stream failed");
    yield { type: "error", message };
  }
}

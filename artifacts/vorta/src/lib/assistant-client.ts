// Server-Sent Events client for the assistant streaming endpoint.
// Orval's generated hooks can't handle SSE; this is a hand-written fetch with ReadableStream parsing.

const TOKEN_KEY = "vorta_token";

export interface StreamCallbacks {
  onText: (delta: string) => void;
  onDone: (stopReason: string | null) => void;
  onError: (message: string) => void;
}

export interface StreamHandle {
  abort: () => void;
  promise: Promise<void>;
}

/**
 * Streams an assistant reply via SSE. Returns an abort handle and a promise
 * that resolves when the stream ends (normally, by error, or by abort).
 */
export function streamAssistantMessage(
  sessionId: string,
  content: string,
  callbacks: StreamCallbacks,
): StreamHandle {
  const controller = new AbortController();
  const token = typeof window !== "undefined" ? localStorage.getItem(TOKEN_KEY) : null;

  const promise = (async () => {
    try {
      const response = await fetch(
        `/api/assistant/sessions/${encodeURIComponent(sessionId)}/messages`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ content }),
          signal: controller.signal,
        },
      );

      if (!response.ok) {
        const text = await response.text().catch(() => "");
        let message = `HTTP ${response.status}`;
        try {
          const parsed = JSON.parse(text);
          if (parsed.error) message = parsed.error;
        } catch {
          if (text) message = text;
        }
        callbacks.onError(message);
        return;
      }

      if (!response.body) {
        callbacks.onError("No response body");
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        // SSE frames are delimited by \n\n. Process complete frames; leave partial in buffer.
        let frameEnd;
        while ((frameEnd = buffer.indexOf("\n\n")) !== -1) {
          const frame = buffer.slice(0, frameEnd);
          buffer = buffer.slice(frameEnd + 2);
          processFrame(frame, callbacks);
        }
      }

      // Process any trailing partial frame as best-effort
      if (buffer.trim().length > 0) {
        processFrame(buffer, callbacks);
      }
    } catch (err) {
      if ((err as { name?: string }).name === "AbortError") {
        // User stopped the generation; no error to surface
        return;
      }
      const message = err instanceof Error ? err.message : "Stream connection failed";
      callbacks.onError(message);
    }
  })();

  return { abort: () => controller.abort(), promise };
}

function processFrame(frame: string, callbacks: StreamCallbacks): void {
  // Frame format: each line starts with "data: ". We treat each frame as a single data event.
  const lines = frame.split("\n");
  for (const line of lines) {
    if (!line.startsWith("data: ")) continue;
    const payload = line.slice(6).trim();
    if (payload === "[DONE]") {
      // Terminal sentinel; the prior "done" event already fired
      continue;
    }
    try {
      const event = JSON.parse(payload) as
        | { type: "text"; delta: string }
        | { type: "done"; stopReason: string | null }
        | { type: "error"; message: string };
      if (event.type === "text") callbacks.onText(event.delta);
      else if (event.type === "done") callbacks.onDone(event.stopReason);
      else if (event.type === "error") callbacks.onError(event.message);
    } catch {
      // Malformed frame — skip silently
    }
  }
}

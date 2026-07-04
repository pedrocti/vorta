import type { Logger as PinoLogger } from "pino";

export type Logger = Pick<PinoLogger, "info" | "warn" | "error" | "debug">;

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export type StreamChunk =
  | { type: "text"; delta: string }
  | { type: "done"; stopReason: string | null }
  | { type: "error"; message: string };

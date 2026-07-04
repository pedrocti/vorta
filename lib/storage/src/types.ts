import type { Logger as PinoLogger } from "pino";

export type Logger = Pick<PinoLogger, "info" | "warn" | "error" | "debug">;

export interface StoredFile {
  storageKey: string;
  size: number;
}

export interface StorageReadResult {
  buffer: Buffer;
  size: number;
}

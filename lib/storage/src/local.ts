import { promises as fs } from "node:fs";
import * as path from "node:path";
import { randomBytes } from "node:crypto";
import type { StoredFile, StorageReadResult, Logger } from "./types";

// Storage root is intentionally OUTSIDE the workspace directory so there is
// zero risk of accidentally committing user uploads to git.
// LOCAL STORAGE NOTE: development/testing implementation only.
// Before production users, swap this module for a cloud storage provider (R2/S3).
const STORAGE_ROOT = process.env["VORTA_STORAGE_ROOT"] ?? path.join(process.env["HOME"] ?? "/home/runner", ".vorta-storage");

export function generateStorageKey(scope: string, userId: string, extension: string): string {
  const safeExt = extension.toLowerCase().replace(/[^a-z0-9]/g, "");
  const randomId = randomBytes(8).toString("hex");
  return `${scope}/${userId}/${randomId}.${safeExt}`;
}

function resolvePath(storageKey: string): string {
  if (storageKey.includes("..") || storageKey.startsWith("/")) {
    throw new Error("Invalid storage key");
  }
  return path.join(STORAGE_ROOT, storageKey);
}

export async function saveFile(
  storageKey: string,
  data: Buffer,
  logger?: Logger,
): Promise<StoredFile> {
  const fullPath = resolvePath(storageKey);
  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, data);
  logger?.debug({ storageKey, size: data.length }, "File saved");
  return { storageKey, size: data.length };
}

export async function readFile(
  storageKey: string,
  logger?: Logger,
): Promise<StorageReadResult> {
  const fullPath = resolvePath(storageKey);
  const buffer = await fs.readFile(fullPath);
  logger?.debug({ storageKey, size: buffer.length }, "File read");
  return { buffer, size: buffer.length };
}

export async function deleteFile(
  storageKey: string,
  logger?: Logger,
): Promise<void> {
  const fullPath = resolvePath(storageKey);
  try {
    await fs.unlink(fullPath);
    logger?.debug({ storageKey }, "File deleted");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return;
    throw err;
  }
}

export async function fileExists(storageKey: string): Promise<boolean> {
  const fullPath = resolvePath(storageKey);
  try {
    await fs.access(fullPath);
    return true;
  } catch {
    return false;
  }
}

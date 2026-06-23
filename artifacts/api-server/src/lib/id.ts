import { nanoid } from "nanoid";

export function generateId(prefix = ""): string {
  const id = nanoid(21);
  return prefix ? `${prefix}_${id}` : id;
}

export function generateReference(): string {
  const timestamp = Date.now().toString(36).toUpperCase();
  const random = nanoid(8).toUpperCase();
  return `VRT-${timestamp}-${random}`;
}

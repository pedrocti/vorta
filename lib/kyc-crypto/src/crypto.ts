import { createCipheriv, createDecipheriv, randomBytes, createHash } from "node:crypto";

const ALGO = "aes-256-gcm";
const IV_LENGTH = 12;
const TAG_LENGTH = 16;

// COMPLIANCE: KYC_ENCRYPTION_KEY must be present in production.
// It should be a 32-byte value (base64 or hex). If shorter, we derive a 32-byte
// key via SHA-256 so the module never rejects a well-intentioned but short key,
// but production deployments should use a properly generated 32-byte secret.
function getKey(): Buffer {
  const raw = process.env["KYC_ENCRYPTION_KEY"];
  if (!raw) {
    throw new Error("KYC_ENCRYPTION_KEY is not set — refusing to encrypt/decrypt tax IDs");
  }
  // If it's exactly 32 bytes as hex (64 chars) or base64 (~44 chars), use as-is.
  if (raw.length === 64 && /^[0-9a-fA-F]+$/.test(raw)) {
    return Buffer.from(raw, "hex");
  }
  // Otherwise, derive with SHA-256 so we always end up with 32 bytes.
  return createHash("sha256").update(raw).digest();
}

export function isEncryptionConfigured(): boolean {
  return typeof process.env["KYC_ENCRYPTION_KEY"] === "string" && process.env["KYC_ENCRYPTION_KEY"].length > 0;
}

export interface EncryptedField {
  cipher: string;   // base64(iv | ciphertext | authTag)
  last4: string;    // plaintext last 4 chars
}

/**
 * Encrypt a tax identifier (SSN, NIN, TIN, etc.).
 * Returns the ciphertext (base64) and the last 4 plaintext chars for display.
 * Non-alphanumeric characters (hyphens, spaces) are preserved in ciphertext
 * but stripped for the last4 field so display is consistent.
 */
export function encryptTaxId(plaintext: string): EncryptedField {
  const key = getKey();
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGO, key, iv);
  const enc = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  const combined = Buffer.concat([iv, enc, tag]);
  const digits = plaintext.replace(/[^a-zA-Z0-9]/g, "");
  return {
    cipher: combined.toString("base64"),
    last4: digits.slice(-4),
  };
}

/**
 * Decrypt a tax identifier. Throws on tag mismatch or invalid input.
 * IMPORTANT: every call to decrypt should be audit-logged by the caller.
 * COMPLIANCE: never log the plaintext result.
 */
export function decryptTaxId(cipherBase64: string): string {
  const key = getKey();
  const combined = Buffer.from(cipherBase64, "base64");
  if (combined.length < IV_LENGTH + TAG_LENGTH) {
    throw new Error("Invalid ciphertext (too short)");
  }
  const iv = combined.subarray(0, IV_LENGTH);
  const tag = combined.subarray(combined.length - TAG_LENGTH);
  const ct = combined.subarray(IV_LENGTH, combined.length - TAG_LENGTH);
  const decipher = createDecipheriv(ALGO, key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]).toString("utf8");
}

/**
 * Extract last 4 digits/chars from a plaintext tax ID (for storing display value
 * without needing to decrypt).
 */
export function last4(plaintext: string): string {
  return plaintext.replace(/[^a-zA-Z0-9]/g, "").slice(-4);
}

/**
 * Produce a masked representation of a tax ID for display, given only the last 4.
 * SSN example: maskTaxId("1234", "US") → "***-**-1234"
 * NIN example: maskTaxId("34C", "UK") → "** ** ** 34 C"  (UK NIN is XX 99 99 99 X)
 * Generic:      maskTaxId("1234", "OTHER") → "****1234"
 */
export function maskTaxId(last4Value: string, jurisdiction: "US" | "UK" | "OTHER"): string {
  const l4 = last4Value.slice(-4);
  if (jurisdiction === "US") return `***-**-${l4}`;
  if (jurisdiction === "UK") return `** ** ** ${l4.slice(0, 2)} ${l4.slice(2) || ""}`.trim();
  return `****${l4}`;
}

import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

// AES-256-GCM. Format: base64(iv:12 | tag:16 | ciphertext:n)
const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const TAG_LENGTH = 16;

let cachedKey: Buffer | null = null;

function getKey(): Buffer {
  if (cachedKey) return cachedKey;
  const raw = process.env["EMAIL_CREDENTIAL_KEY"];
  if (!raw) {
    throw new Error(
      "EMAIL_CREDENTIAL_KEY env var is required. Generate with: node -e \"console.log(require('crypto').randomBytes(32).toString('base64'))\"",
    );
  }
  // A base64 value of exactly 32 bytes is used as-is (existing setups keep working).
  // Any other secret of 32+ characters, such as one Railway generates, is hashed to 32 bytes.
  const decoded = Buffer.from(raw, "base64");
  if (decoded.length === 32 && /^[A-Za-z0-9+/]{43}=?$/.test(raw.trim())) {
    cachedKey = decoded;
  } else if (raw.length >= 32) {
    cachedKey = createHash("sha256").update(raw, "utf8").digest();
  } else {
    throw new Error("EMAIL_CREDENTIAL_KEY must be at least 32 characters long.");
  }
  return cachedKey;
}

export function encrypt(plaintext: string): string {
  const key = getKey();
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, ct]).toString("base64");
}

export function decrypt(encoded: string): string {
  const key = getKey();
  const buf = Buffer.from(encoded, "base64");
  if (buf.length < IV_LENGTH + TAG_LENGTH + 1) {
    throw new Error("Encrypted payload too short");
  }
  const iv = buf.subarray(0, IV_LENGTH);
  const tag = buf.subarray(IV_LENGTH, IV_LENGTH + TAG_LENGTH);
  const ct = buf.subarray(IV_LENGTH + TAG_LENGTH);
  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);
  const pt = Buffer.concat([decipher.update(ct), decipher.final()]);
  return pt.toString("utf8");
}

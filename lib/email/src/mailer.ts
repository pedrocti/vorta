import nodemailer, { type Transporter } from "nodemailer";
import { db, smtpSettingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { decrypt } from "./encryption";
import type { Logger } from "./types";

interface CacheEntry {
  transporter: Transporter;
  fromAddress: string;
  fromName: string;
  loadedAt: number;
}

interface MailerHandle {
  transporter: Transporter;
  fromAddress: string;
  fromName: string;
}

let cache: CacheEntry | null = null;
const CACHE_TTL_MS = 60_000;

export function invalidateMailerCache(): void {
  cache = null;
}

export async function getMailer(logger?: Logger): Promise<MailerHandle | null> {
  if (cache && Date.now() - cache.loadedAt < CACHE_TTL_MS) {
    return cache;
  }

  const rows = await db
    .select()
    .from(smtpSettingsTable)
    .where(eq(smtpSettingsTable.id, "default"))
    .limit(1);

  const settings = rows[0];
  if (!settings) {
    logger?.debug("No SMTP settings configured");
    return null;
  }
  if (!settings.enabled) {
    logger?.debug("SMTP is configured but disabled");
    return null;
  }

  let password: string;
  try {
    password = decrypt(settings.passwordEncrypted);
  } catch (err) {
    logger?.error({ err }, "Failed to decrypt SMTP password");
    return null;
  }

  const transporter = nodemailer.createTransport({
    host: settings.host,
    port: settings.port,
    secure: settings.secure,
    auth: { user: settings.username, pass: password },
  });

  cache = {
    transporter,
    fromAddress: settings.fromAddress,
    fromName: settings.fromName,
    loadedAt: Date.now(),
  };
  return cache;
}

import nodemailer from "nodemailer";
import { db, smtpSettingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { decrypt } from "./encryption";
import type { Logger } from "./types";

export interface OutgoingMessage {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface MailerHandle {
  provider: "SMTP" | "RESEND";
  fromAddress: string;
  fromName: string;
  send: (msg: OutgoingMessage) => Promise<{ messageId: string }>;
}

let cache: (MailerHandle & { loadedAt: number }) | null = null;
const CACHE_TTL_MS = 60_000;

export function invalidateMailerCache(): void {
  cache = null;
}

// Resend's HTTPS API. Railway blocks outbound SMTP below the Pro plan, so this is
// the route that works everywhere. RESEND_API_URL exists only so tests can point
// it at a local stand-in.
function resendSender(apiKey: string): MailerHandle["send"] {
  const url = process.env["RESEND_API_URL"] || "https://api.resend.com/emails";
  return async (msg) => {
    const res = await fetch(url, {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({ from: msg.from, to: [msg.to], subject: msg.subject, html: msg.html, text: msg.text }),
      signal: AbortSignal.timeout(15_000),
    });
    const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string; name?: string };
    if (!res.ok) {
      // Resend explains the problem in plain words, e.g. an unverified sending domain.
      throw new Error(`Resend ${res.status}: ${body.message ?? res.statusText}`);
    }
    return { messageId: body.id ?? "" };
  };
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
    logger?.debug("No email settings configured");
    return null;
  }
  if (!settings.enabled) {
    logger?.debug("Email is configured but disabled");
    return null;
  }

  let secret: string;
  try {
    secret = decrypt(settings.passwordEncrypted);
  } catch (err) {
    logger?.error({ err }, "Failed to decrypt the stored email password or API key");
    return null;
  }

  let send: MailerHandle["send"];
  if (settings.provider === "RESEND") {
    send = resendSender(secret);
  } else {
    const transporter = nodemailer.createTransport({
      host: settings.host,
      port: settings.port,
      secure: settings.secure,
      auth: { user: settings.username, pass: secret },
      // Fail in seconds, not minutes, when the SMTP port is blocked (as on Railway Hobby).
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });
    send = async (msg) => ({ messageId: (await transporter.sendMail(msg)).messageId });
  }

  cache = {
    provider: settings.provider === "RESEND" ? "RESEND" : "SMTP",
    fromAddress: settings.fromAddress,
    fromName: settings.fromName,
    send,
    loadedAt: Date.now(),
  };
  return cache;
}

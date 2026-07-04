import type { RenderedTemplate, TemplateData } from "../types";
import { layout, heading, paragraph, cta, escape as e } from "./_layout";

export function passwordResetUser(d: TemplateData["passwordResetUser"]): RenderedTemplate {
  const subject = "Reset your Vorta password";
  const body = [
    heading("Reset your password"),
    paragraph(`Hi ${e(d.userName)}, we received a request to reset your Vorta password. Click the button below to set a new one. This link will expire in 1 hour.`),
    cta(d.resetUrl, "Set new password"),
    paragraph(`If the button doesn't work, paste this URL into your browser:`),
    paragraph(`<code style="font-family:monospace;font-size:12px;word-break:break-all;color:#A0A0A8;">${e(d.resetUrl)}</code>`),
    paragraph(`If you didn't request this, you can safely ignore this email — your password won't change.`),
  ].join("");
  const text = [
    `Hi ${d.userName}, reset your Vorta password using the link below.`,
    "",
    `This link expires in 1 hour:`,
    d.resetUrl,
    "",
    "If you didn't request this, ignore this email.",
  ].join("\n");
  return { subject, html: layout(subject, body), text };
}

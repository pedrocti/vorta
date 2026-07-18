import type { RenderedTemplate, TemplateData } from "../types";
import { layout, heading, paragraph, cta, escape as e } from "./_layout";

export function kycApprovedUser(d: TemplateData["kycApprovedUser"]): RenderedTemplate {
  const subject = "You're verified · Vorta";
  const body = [
    heading("Your identity has been verified"),
    paragraph(`Hi ${e(d.userName)}, your KYC review is complete and your account is now fully verified. You can now send transfers, apply for a card, and use every feature on Vorta.`),
    cta(d.dashboardUrl, "Go to dashboard"),
  ].join("");
  const text = [
    "Your identity has been verified on Vorta.",
    "",
    `Hi ${d.userName}, your KYC review is complete. Your account is now fully verified.`,
    "",
    `Dashboard: ${d.dashboardUrl}`,
  ].join("\n");
  return { subject, html: layout(subject, body), text };
}

import type { RenderedTemplate, TemplateData } from "../types";
import { layout, heading, paragraph, detailsTable, row, cta, escape as e } from "./_layout";

export function kycRejectedUser(d: TemplateData["kycRejectedUser"]): RenderedTemplate {
  const subject = "KYC review — action needed · Vorta";
  const body = [
    heading("Your verification could not be approved"),
    paragraph(`Hi ${e(d.userName)}, we reviewed your submitted identity documents and were unable to verify your account.`),
    detailsTable([row("Reason", e(d.reason))]),
    paragraph("You can review the reason above, correct the issue, and resubmit your KYC information from your dashboard. If you have questions, contact support."),
    cta(d.supportUrl, "Contact support"),
  ].join("");
  const text = [
    "Your Vorta verification could not be approved.",
    "",
    `Reason: ${d.reason}`,
    "",
    "You can correct the issue and resubmit from your dashboard.",
    `Support: ${d.supportUrl}`,
  ].join("\n");
  return { subject, html: layout(subject, body), text };
}

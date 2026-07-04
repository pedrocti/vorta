import type { RenderedTemplate, TemplateData } from "../types";
import { layout, heading, paragraph, detailsTable, row, cta, escape as e } from "./_layout";

export function depositRejectedUser(d: TemplateData["depositRejectedUser"]): RenderedTemplate {
  const subject = `Deposit rejected · ${d.asset}`;
  const body = [
    heading("Your deposit could not be approved"),
    paragraph(`Hi ${e(d.userName)}, the deposit you submitted has been reviewed and could not be approved.`),
    detailsTable([
      row("Asset", e(d.asset)),
      row("Network", e(d.network)),
      row("Reason", e(d.reason)),
    ]),
    paragraph("If you believe this is a mistake, reach out to support and reference the transaction in your account."),
    cta(d.supportUrl, "Contact support"),
  ].join("");
  const text = [
    "Your Vorta deposit has been rejected.",
    "",
    `Asset: ${d.asset}`,
    `Network: ${d.network}`,
    `Reason: ${d.reason}`,
    "",
    `Support: ${d.supportUrl}`,
  ].join("\n");
  return { subject, html: layout(subject, body), text };
}

import type { RenderedTemplate, TemplateData } from "../types";
import { layout, heading, paragraph, detailsTable, row, cta, escape as e } from "./_layout";

export function withdrawalRejectedUser(d: TemplateData["withdrawalRejectedUser"]): RenderedTemplate {
  const subject = `Your withdrawal was rejected · ${d.amount} ${d.asset}`;
  const body = [
    heading("Your withdrawal was rejected"),
    paragraph(`Hi ${e(d.userName)}, your withdrawal of ${e(d.amount)} ${e(d.asset)} was not processed. The full amount has been credited back to your Vorta balance.`),
    detailsTable([
      row("Amount", `${e(d.amount)} ${e(d.asset)}`),
      row("Network", e(d.network)),
      row("Reason", e(d.reason)),
    ]),
    paragraph("If you have questions about this decision, please contact support."),
    cta(d.supportUrl, "Contact support"),
  ].join("");
  const text = [
    `Hi ${d.userName}, your withdrawal of ${d.amount} ${d.asset} was rejected.`,
    "The full amount has been credited back to your Vorta balance.",
    "",
    `Reason: ${d.reason}`,
    "",
    `Support: ${d.supportUrl}`,
  ].join("\n");
  return { subject, html: layout(subject, body), text };
}

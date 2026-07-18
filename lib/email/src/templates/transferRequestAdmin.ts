import type { RenderedTemplate, TemplateData } from "../types";
import { layout, heading, paragraph, detailsTable, row, cta, escape as e } from "./_layout";

export function transferRequestAdmin(d: TemplateData["transferRequestAdmin"]): RenderedTemplate {
  const subject = `New transfer request · ${d.sourceAmount} ${d.sourceCurrency} · ${d.userEmail}`;
  const body = [
    heading("A new transfer request needs review"),
    paragraph(`${e(d.userName)} (${e(d.userEmail)}) requested a transfer of ${e(d.sourceAmount)} ${e(d.sourceCurrency)}.`),
    detailsTable([
      row("Amount", `${e(d.sourceAmount)} ${e(d.sourceCurrency)}`),
      row("Destination type", e(d.destinationType)),
      row("User", `${e(d.userName)} (${e(d.userEmail)})`),
      row("Submitted", d.submittedAt.toISOString()),
    ]),
    cta(d.adminUrl, "Review transfer"),
  ].join("");
  const text = [
    "A new transfer request needs review on Vorta.",
    "",
    `Amount: ${d.sourceAmount} ${d.sourceCurrency}`,
    `Destination type: ${d.destinationType}`,
    `User: ${d.userName} <${d.userEmail}>`,
    `Submitted: ${d.submittedAt.toISOString()}`,
    "",
    `Review: ${d.adminUrl}`,
  ].join("\n");
  return { subject, html: layout(subject, body), text };
}

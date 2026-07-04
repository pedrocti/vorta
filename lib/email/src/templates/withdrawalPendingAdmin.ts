import type { RenderedTemplate, TemplateData } from "../types";
import { layout, heading, paragraph, detailsTable, row, cta, escape as e } from "./_layout";

export function withdrawalPendingAdmin(d: TemplateData["withdrawalPendingAdmin"]): RenderedTemplate {
  const subject = `Withdrawal request · ${d.amount} ${d.asset} · ${d.userEmail}`;
  const body = [
    heading("A withdrawal request needs review"),
    paragraph(`${e(d.userName)} (${e(d.userEmail)}) submitted a withdrawal request. The user's balance has already been debited. Approve to confirm send, or reject to refund.`),
    detailsTable([
      row("Amount", `${e(d.amount)} ${e(d.asset)}`),
      row("Network", e(d.network)),
      row("Destination", e(d.destinationAddress)),
      row("Reference", e(d.reference)),
      row("Submitted at", d.submittedAt.toISOString()),
    ]),
    cta(d.adminUrl, "Review withdrawal"),
  ].join("");
  const text = [
    "A withdrawal request needs review on Vorta.",
    "",
    `User: ${d.userName} <${d.userEmail}>`,
    `Amount: ${d.amount} ${d.asset}`,
    `Network: ${d.network}`,
    `Destination: ${d.destinationAddress}`,
    `Reference: ${d.reference}`,
    `Submitted: ${d.submittedAt.toISOString()}`,
    "",
    `Review: ${d.adminUrl}`,
  ].join("\n");
  return { subject, html: layout(subject, body), text };
}

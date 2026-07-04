import type { RenderedTemplate, TemplateData } from "../types";
import { layout, heading, paragraph, detailsTable, row, cta, escape as e } from "./_layout";

export function withdrawalApprovedUser(d: TemplateData["withdrawalApprovedUser"]): RenderedTemplate {
  const subject = `Your withdrawal was sent · ${d.amount} ${d.asset}`;
  const body = [
    heading("Your withdrawal was sent"),
    paragraph(`Hi ${e(d.userName)}, your withdrawal of ${e(d.amount)} ${e(d.asset)} has been broadcast to the ${e(d.network)} network. You can verify it on a block explorer using the transaction hash below.`),
    detailsTable([
      row("Amount", `${e(d.amount)} ${e(d.asset)}`),
      row("Network", e(d.network)),
      row("Destination", e(d.destinationAddress)),
      row("Transaction hash", e(d.txHash)),
      ...(d.adminNotes ? [row("Note", e(d.adminNotes))] : []),
    ]),
    cta(d.dashboardUrl, "View on Vorta"),
  ].join("");
  const text = [
    `Hi ${d.userName}, your withdrawal of ${d.amount} ${d.asset} has been sent.`,
    "",
    `Amount: ${d.amount} ${d.asset}`,
    `Network: ${d.network}`,
    `Destination: ${d.destinationAddress}`,
    `Tx hash: ${d.txHash}`,
    ...(d.adminNotes ? [`Note: ${d.adminNotes}`] : []),
    "",
    `Vorta: ${d.dashboardUrl}`,
  ].join("\n");
  return { subject, html: layout(subject, body), text };
}

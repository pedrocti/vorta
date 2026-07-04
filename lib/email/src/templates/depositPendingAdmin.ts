import type { RenderedTemplate, TemplateData } from "../types";
import { layout, heading, paragraph, detailsTable, row, cta, escape as e } from "./_layout";

export function depositPendingAdmin(d: TemplateData["depositPendingAdmin"]): RenderedTemplate {
  const subject = `New pending deposit · ${d.asset} on ${d.network} · ${d.userEmail}`;
  const body = [
    heading("A user confirmed a deposit"),
    paragraph(`${e(d.userName)} (${e(d.userEmail)}) has marked a deposit as sent. Review and approve or reject in the admin panel.`),
    detailsTable([
      row("Asset", e(d.asset)),
      row("Network", e(d.network)),
      row("Receiving address", e(d.address)),
      row("Session", e(d.sessionId)),
      row("Confirmed at", d.confirmedAt.toISOString()),
      ...(d.txHash ? [row("Tx hash (user-provided)", e(d.txHash))] : []),
      ...(d.userNote ? [row("User note", e(d.userNote))] : []),
    ]),
    cta(d.adminUrl, "Review in admin"),
  ].join("");
  const text = [
    "A user confirmed a deposit on Vorta.",
    "",
    `User: ${d.userName} <${d.userEmail}>`,
    `Asset: ${d.asset}`,
    `Network: ${d.network}`,
    `Address: ${d.address}`,
    `Session: ${d.sessionId}`,
    `Confirmed: ${d.confirmedAt.toISOString()}`,
    ...(d.txHash ? [`Tx hash: ${d.txHash}`] : []),
    ...(d.userNote ? [`Note: ${d.userNote}`] : []),
    "",
    `Review: ${d.adminUrl}`,
  ].join("\n");
  return { subject, html: layout(subject, body), text };
}

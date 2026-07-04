import type { RenderedTemplate, TemplateData } from "../types";
import { layout, heading, paragraph, detailsTable, row, cta, escape as e } from "./_layout";

export function depositApprovedUser(d: TemplateData["depositApprovedUser"]): RenderedTemplate {
  const subject = `Deposit approved · ${d.amount} ${d.asset}`;
  const body = [
    heading(`Your ${d.asset} deposit has been credited`),
    paragraph(`Hi ${e(d.userName)}, your deposit has been verified and added to your wallet balance.`),
    detailsTable([
      row("Amount", `${e(d.amount)} ${e(d.asset)}`),
      row("Network", e(d.network)),
      ...(d.note ? [row("Note", e(d.note))] : []),
    ]),
    cta(d.dashboardUrl, "View dashboard"),
    paragraph("If you didn't make this deposit, contact support immediately."),
  ].join("");
  const text = [
    `Your ${d.asset} deposit has been credited.`,
    "",
    `Amount: ${d.amount} ${d.asset}`,
    `Network: ${d.network}`,
    ...(d.note ? [`Note: ${d.note}`] : []),
    "",
    `Dashboard: ${d.dashboardUrl}`,
  ].join("\n");
  return { subject, html: layout(subject, body), text };
}

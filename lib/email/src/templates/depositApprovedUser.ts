import type { RenderedTemplate, TemplateData } from "../types";
import { layout, heading, paragraph, detailsTable, row, cta, escape as e } from "./_layout";

export function depositApprovedUser(d: TemplateData["depositApprovedUser"]): RenderedTemplate {
  const credited = d.creditedCurrency === "USD" ? `$${d.amount}` : `${d.amount} ${d.creditedCurrency}`;
  const converted = !!d.originalAmount;
  const subject = `Deposit approved · ${credited} credited`;
  const rows: Array<[string, string]> = [
    ...(converted ? [["Received", `${d.originalAmount} ${d.asset}`] as [string, string]] : [["Asset", d.asset] as [string, string]]),
    ["Network", d.network],
    ...(d.usdRate ? [["Rate", `$${d.usdRate} per ${d.asset}`] as [string, string]] : []),
    ["Credited", credited],
    ...(d.note ? [["Note", d.note] as [string, string]] : []),
  ];
  const body = [
    heading(`Your ${d.asset} deposit has been credited`),
    paragraph(`Hi ${e(d.userName)}, your deposit has been verified and ${e(credited)} has been added to your balance.`),
    detailsTable(rows.map(([label, value]) => row(label, e(value)))),
    cta(d.dashboardUrl, "View dashboard"),
    paragraph("If you didn't make this deposit, contact support immediately."),
  ].join("");
  const text = [
    `Your ${d.asset} deposit has been credited.`,
    "",
    ...rows.map(([label, value]) => `${label}: ${value}`),
    "",
    `Dashboard: ${d.dashboardUrl}`,
  ].join("\n");
  return { subject, html: layout(subject, body), text };
}

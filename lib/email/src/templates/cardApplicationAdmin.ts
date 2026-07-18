import type { RenderedTemplate, TemplateData } from "../types";
import { layout, heading, paragraph, detailsTable, row, cta, escape as e } from "./_layout";

export function cardApplicationAdmin(d: TemplateData["cardApplicationAdmin"]): RenderedTemplate {
  const subject = `New card application · ${d.userEmail}`;
  const body = [
    heading("A new card application needs review"),
    paragraph(`${e(d.userName)} (${e(d.userEmail)}) applied for a card as "${e(d.cardholderName)}".`),
    detailsTable([
      row("Cardholder name", e(d.cardholderName)),
      row("User", `${e(d.userName)} (${e(d.userEmail)})`),
      row("Submitted", d.submittedAt.toISOString()),
    ]),
    cta(d.adminUrl, "Review application"),
  ].join("");
  const text = [
    "A new card application needs review on Vorta.",
    "",
    `Cardholder name: ${d.cardholderName}`,
    `User: ${d.userName} <${d.userEmail}>`,
    `Submitted: ${d.submittedAt.toISOString()}`,
    "",
    `Review: ${d.adminUrl}`,
  ].join("\n");
  return { subject, html: layout(subject, body), text };
}

import type { RenderedTemplate, TemplateData } from "../types";
import { layout, heading, paragraph, detailsTable, row, cta, escape as e } from "./_layout";

export function kycSubmittedAdmin(d: TemplateData["kycSubmittedAdmin"]): RenderedTemplate {
  const subject = `KYC submitted for review · ${d.userEmail}`;
  const body = [
    heading("A user submitted KYC for review"),
    paragraph(`${e(d.userName)} (${e(d.userEmail)}) has submitted identity documents and is awaiting verification.`),
    detailsTable([
      row("Name", e(d.userName)),
      row("Email", e(d.userEmail)),
      row("Submitted", d.submittedAt.toISOString()),
    ]),
    cta(d.adminUrl, "Review KYC"),
  ].join("");
  const text = [
    "A user submitted KYC for review on Vorta.",
    "",
    `Name: ${d.userName}`,
    `Email: ${d.userEmail}`,
    `Submitted: ${d.submittedAt.toISOString()}`,
    "",
    `Review: ${d.adminUrl}`,
  ].join("\n");
  return { subject, html: layout(subject, body), text };
}

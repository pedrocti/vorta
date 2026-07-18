import type { RenderedTemplate, TemplateData } from "../types";
import { layout, heading, paragraph, detailsTable, row, cta, escape as e } from "./_layout";

export function conciergeRequestAdmin(d: TemplateData["conciergeRequestAdmin"]): RenderedTemplate {
  const subject = `New concierge request · ${d.category} · ${d.userEmail}`;
  const body = [
    heading("A new concierge request came in"),
    paragraph(`${e(d.userName)} (${e(d.userEmail)}) submitted a ${e(d.category)} request.`),
    detailsTable([
      row("Category", e(d.category)),
      row("Summary", e(d.summary)),
      row("User", `${e(d.userName)} (${e(d.userEmail)})`),
      row("Submitted", d.submittedAt.toISOString()),
    ]),
    cta(d.adminUrl, "View request"),
  ].join("");
  const text = [
    "A new concierge request came in on Vorta.",
    "",
    `Category: ${d.category}`,
    `Summary: ${d.summary}`,
    `User: ${d.userName} <${d.userEmail}>`,
    `Submitted: ${d.submittedAt.toISOString()}`,
    "",
    `View: ${d.adminUrl}`,
  ].join("\n");
  return { subject, html: layout(subject, body), text };
}

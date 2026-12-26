import type { RenderedTemplate, TemplateData } from "../types";
import { layout, heading, paragraph, detailsTable, row, cta, escape as e } from "./_layout";

const LABEL: Record<string, string> = {
  IN_REVIEW: "Your application is being reviewed",
  CONTACTED: "We'll be in touch about your application",
  APPROVED: "Your application has been approved in principle",
  DECLINED: "An update on your loan application",
};

// Tells a user their loan application changed status.
export function loanStatusUser(d: TemplateData["loanStatusUser"]): RenderedTemplate {
  const title = LABEL[d.status] ?? "An update on your loan application";
  const subject = `${title} · ${d.reference}`;
  const body = [
    heading(title),
    paragraph(`Hi ${e(d.userName)},`),
    detailsTable([row("Application", e(d.reference)), row("Amount", e(d.amount))]),
    d.note ? paragraph(e(d.note).replace(/\n/g, "<br>")) : "",
    d.status === "APPROVED" ? paragraph("Our team will contact you to go through the next steps. Nothing is final until you've agreed the terms with us.") : "",
    paragraph("Vorta never asks for a fee to process or release a loan. If anyone asks you to pay to receive a loan, don't pay, and contact support@vortahive.com."),
    cta(d.url, "View application"),
  ].join("");
  const text = [subject, "", d.note ?? "", "", "Vorta never asks for a fee to process or release a loan.", `View: ${d.url}`].join("\n");
  return { subject, html: layout(subject, body), text };
}

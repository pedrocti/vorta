import type { RenderedTemplate, TemplateData } from "../types";
import { layout, heading, detailsTable, row, cta, escape as e } from "./_layout";

// Tells admins a user applied for a loan.
export function loanApplicationAdmin(d: TemplateData["loanApplicationAdmin"]): RenderedTemplate {
  const subject = `New ${d.loanType.toLowerCase()} loan application ${d.reference} · ${d.amount}`;
  const body = [
    heading("A user applied for a loan"),
    detailsTable([
      row("Application", e(d.reference)),
      row("Applicant", `${e(d.userName)} (${e(d.userEmail)})`),
      row("Type", e(d.loanType === "BUSINESS" ? "Business" : "Personal")),
      row("Amount", e(d.amount)),
      row("Term", `${d.termMonths} months`),
    ]),
    cta(d.adminUrl, "Review application"),
  ].join("");
  const text = [subject, "", `Applicant: ${d.userName} (${d.userEmail})`, `Amount: ${d.amount} over ${d.termMonths} months`, "", `Review: ${d.adminUrl}`].join("\n");
  return { subject, html: layout(subject, body), text };
}

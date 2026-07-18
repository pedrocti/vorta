import type { RenderedTemplate, TemplateData } from "../types";
import { layout, heading, paragraph, detailsTable, row, cta, escape as e } from "./_layout";

export function newSignupAdmin(d: TemplateData["newSignupAdmin"]): RenderedTemplate {
  const subject = `New user signup · ${d.userEmail}`;
  const body = [
    heading("A new user just signed up"),
    paragraph(`${e(d.userName)} (${e(d.userEmail)}) created an account.`),
    detailsTable([
      row("Name", e(d.userName)),
      row("Email", e(d.userEmail)),
      row("Signed up", d.signupAt.toISOString()),
    ]),
    cta(d.adminUrl, "View in admin"),
  ].join("");
  const text = [
    "A new user just signed up on Vorta.",
    "",
    `Name: ${d.userName}`,
    `Email: ${d.userEmail}`,
    `Signed up: ${d.signupAt.toISOString()}`,
    "",
    `View: ${d.adminUrl}`,
  ].join("\n");
  return { subject, html: layout(subject, body), text };
}

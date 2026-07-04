import type { RenderedTemplate, TemplateData } from "../types";
import { layout, heading, paragraph, detailsTable, row, escape as e } from "./_layout";

export function smtpTest(d: TemplateData["smtpTest"]): RenderedTemplate {
  const subject = "Vorta SMTP test — success";
  const body = [
    heading("SMTP is working"),
    paragraph("If you're reading this, your SMTP configuration is correctly authenticated and delivering mail."),
    detailsTable([
      row("Triggered by", e(d.triggeredBy)),
      row("Triggered at", d.triggeredAt.toISOString()),
    ]),
  ].join("");
  const text = [
    "Vorta SMTP test — success.",
    "",
    `Triggered by: ${d.triggeredBy}`,
    `Triggered at: ${d.triggeredAt.toISOString()}`,
  ].join("\n");
  return { subject, html: layout(subject, body), text };
}

import type { RenderedTemplate, TemplateData } from "../types";
import { layout, heading, paragraph, detailsTable, row, cta, escape as e } from "./_layout";

// Tells admins a client says they've paid a payment link, so someone can check it.
export function paymentLinkSubmittedAdmin(d: TemplateData["paymentLinkSubmittedAdmin"]): RenderedTemplate {
  const subject = `Payment submitted ${d.reference} · ${d.amount} ${d.currency}`;
  const body = [
    heading("A client says they've paid"),
    detailsTable([
      row("Link", `${e(d.reference)} · ${e(d.title)}`),
      row("Client", e(d.clientName)),
      row("Amount", `${e(d.amount)} ${e(d.currency)}`),
      row("Their reference", e(d.payerReference)),
    ]),
    d.payerNote ? paragraph(e(d.payerNote).replace(/\n/g, "<br>")) : "",
    paragraph("Check the payment has actually arrived before confirming it."),
    cta(d.adminUrl, "Review payment"),
  ].join("");
  const text = [subject, "", `Client: ${d.clientName}`, `Their reference: ${d.payerReference}`, d.payerNote ?? "", "", `Review: ${d.adminUrl}`].join("\n");
  return { subject, html: layout(subject, body), text };
}

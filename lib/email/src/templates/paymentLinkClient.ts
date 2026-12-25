import type { RenderedTemplate, TemplateData } from "../types";
import { layout, heading, paragraph, detailsTable, row, cta, escape as e } from "./_layout";

// Sends a client the payment link an admin created for them.
export function paymentLinkClient(d: TemplateData["paymentLinkClient"]): RenderedTemplate {
  const subject = `Payment request ${d.reference} · ${d.title}`;
  const body = [
    heading("You have a payment request from VortaHive"),
    paragraph(`Hi ${e(d.clientName)}, here are the details of your payment.`),
    detailsTable([
      row("For", e(d.title)),
      row("Amount", `${e(d.amount)} ${e(d.currency)}`),
      row("Pay by", e(d.expiresAt)),
      row("Reference", e(d.reference)),
    ]),
    cta(d.payUrl, "View payment details"),
    paragraph("Only pay using the details on this VortaHive page. If anything looks wrong, contact support@vortahive.com before paying."),
  ].join("");
  const text = [subject, "", `For: ${d.title}`, `Amount: ${d.amount} ${d.currency}`, `Pay by: ${d.expiresAt}`, "", `Details: ${d.payUrl}`, "", "Only pay using the details on this VortaHive page. Questions: support@vortahive.com"].join("\n");
  return { subject, html: layout(subject, body), text };
}

import type { RenderedTemplate, TemplateData } from "../types";
import { layout, heading, paragraph, detailsTable, row, cta, escape as e } from "./_layout";

// Sends the user the merchant the admin nominated, and how to pay.
export function merchantDepositInstructionsUser(d: TemplateData["merchantDepositInstructionsUser"]): RenderedTemplate {
  const subject = `How to complete your ${d.amount} ${d.currency} deposit`;
  const body = [
    heading("Your merchant deposit instructions are ready"),
    paragraph(`Hi ${e(d.userName)}, here is the merchant for your deposit. Follow the instructions, then mark the deposit as paid in your account.`),
    detailsTable([
      row("Amount", `${e(d.amount)} ${e(d.currency)}`),
      row("Merchant", e(d.merchantName)),
    ]),
    paragraph(e(d.merchantDetails).replace(/\n/g, "<br>")),
    paragraph(e(d.instructions).replace(/\n/g, "<br>")),
    cta(d.depositUrl, "Open deposit"),
    paragraph("Only pay the merchant shown in your Vorta account. Vorta staff will never ask you to pay anyone else."),
  ].join("");
  const text = [
    "Your merchant deposit instructions are ready.",
    "",
    `Amount: ${d.amount} ${d.currency}`,
    `Merchant: ${d.merchantName}`,
    "",
    d.merchantDetails,
    "",
    d.instructions,
    "",
    `Open: ${d.depositUrl}`,
    "",
    "Only pay the merchant shown in your Vorta account. Vorta staff will never ask you to pay anyone else.",
  ].join("\n");
  return { subject, html: layout(subject, body), text };
}

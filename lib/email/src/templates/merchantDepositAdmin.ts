import type { RenderedTemplate, TemplateData } from "../types";
import { layout, heading, paragraph, detailsTable, row, cta, escape as e } from "./_layout";

// Tells admins a merchant deposit needs them: a new request (send instructions)
// or a user who says they have paid (verify and approve).
export function merchantDepositAdmin(d: TemplateData["merchantDepositAdmin"]): RenderedTemplate {
  const paid = d.event === "PAID";
  const subject = paid
    ? `Merchant deposit paid · ${d.amount} ${d.currency} · ${d.userEmail}`
    : `New merchant deposit request · ${d.amount} ${d.currency} · ${d.userEmail}`;
  const rows = [
    row("User", `${e(d.userName)} (${e(d.userEmail)})`),
    row("Amount", `${e(d.amount)} ${e(d.currency)}`),
    ...(d.paymentReference ? [row("Payment reference", e(d.paymentReference))] : []),
    ...(d.note ? [row("Note", e(d.note))] : []),
  ];
  const body = [
    heading(paid ? "A merchant deposit is marked as paid" : "A user wants to deposit through a merchant"),
    paragraph(paid
      ? "Verify the payment with the merchant, then approve it with the amount received and the USD rate."
      : "Reply with the merchant's details, requirements and instructions so the user can pay."),
    detailsTable(rows),
    cta(d.adminUrl, paid ? "Review payment" : "Send instructions"),
  ].join("");
  const text = [
    subject,
    "",
    `User: ${d.userName} (${d.userEmail})`,
    `Amount: ${d.amount} ${d.currency}`,
    ...(d.paymentReference ? [`Payment reference: ${d.paymentReference}`] : []),
    ...(d.note ? [`Note: ${d.note}`] : []),
    "",
    `Open: ${d.adminUrl}`,
  ].join("\n");
  return { subject, html: layout(subject, body), text };
}

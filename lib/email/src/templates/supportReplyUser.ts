import type { RenderedTemplate, TemplateData } from "../types";
import { layout, heading, paragraph, cta, escape as e } from "./_layout";

// Tells a user that support has replied to their ticket.
export function supportReplyUser(d: TemplateData["supportReplyUser"]): RenderedTemplate {
  const subject = `Support replied · ${d.reference} · ${d.subject}`;
  const body = [
    heading(`Hi ${e(d.userName || "there")}, we've replied to your ticket`),
    paragraph(`<strong>${e(d.subject)}</strong> (${e(d.reference)})`),
    paragraph(e(d.message).replace(/\n/g, "<br>")),
    d.resolved ? paragraph("We've marked this as resolved. If you still need help, just reply and the ticket reopens.") : "",
    cta(d.ticketUrl, "View and reply"),
  ].join("");
  const text = [subject, "", d.message, "", d.resolved ? "Marked as resolved. Reply to reopen." : "", `View and reply: ${d.ticketUrl}`].join("\n");
  return { subject, html: layout(subject, body), text };
}

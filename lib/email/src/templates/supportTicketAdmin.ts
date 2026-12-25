import type { RenderedTemplate, TemplateData } from "../types";
import { layout, heading, paragraph, detailsTable, row, cta, escape as e } from "./_layout";

// Tells admins a support ticket needs them: a new ticket, or a reply from the user.
export function supportTicketAdmin(d: TemplateData["supportTicketAdmin"]): RenderedTemplate {
  const isNew = d.event === "NEW";
  const subject = isNew
    ? `New support ticket ${d.reference} · ${d.subject}`
    : `Reply on ticket ${d.reference} · ${d.subject}`;
  const body = [
    heading(isNew ? "A user opened a support ticket" : "A user replied to a support ticket"),
    detailsTable([
      row("Ticket", e(d.reference)),
      row("User", `${e(d.userName)} (${e(d.userEmail)})`),
      row("Category", e(d.category)),
      row("Subject", e(d.subject)),
    ]),
    paragraph(e(d.message).replace(/\n/g, "<br>")),
    cta(d.adminUrl, "Open ticket"),
  ].join("");
  const text = [subject, "", `User: ${d.userName} (${d.userEmail})`, `Category: ${d.category}`, "", d.message, "", `Open: ${d.adminUrl}`].join("\n");
  return { subject, html: layout(subject, body), text };
}

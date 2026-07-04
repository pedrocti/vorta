import { getMailer } from "./mailer";
import { renderTemplate } from "./templates";
import type { Logger, SendResult, TemplateData, TemplateKey } from "./types";

export async function sendEmail<T extends TemplateKey>(
  template: T,
  to: string,
  data: TemplateData[T],
  logger?: Logger,
): Promise<SendResult> {
  const mailer = await getMailer(logger);
  if (!mailer) {
    const msg = "SMTP not configured or disabled";
    logger?.warn({ template, to }, msg);
    return { success: false, error: msg };
  }

  const rendered = renderTemplate(template, data);

  try {
    const info = await mailer.transporter.sendMail({
      from: `"${mailer.fromName}" <${mailer.fromAddress}>`,
      to,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    });
    logger?.info({ template, to, messageId: info.messageId }, "Email sent");
    return { success: true, messageId: info.messageId };
  } catch (err) {
    const error = err instanceof Error ? err.message : "Unknown send error";
    logger?.error({ template, to, err }, "Email send failed");
    return { success: false, error };
  }
}

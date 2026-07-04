import type { RenderedTemplate, TemplateData, TemplateKey } from "../types";
import { depositPendingAdmin } from "./depositPendingAdmin";
import { depositApprovedUser } from "./depositApprovedUser";
import { depositRejectedUser } from "./depositRejectedUser";
import { withdrawalPendingAdmin } from "./withdrawalPendingAdmin";
import { withdrawalApprovedUser } from "./withdrawalApprovedUser";
import { withdrawalRejectedUser } from "./withdrawalRejectedUser";
import { passwordResetUser } from "./passwordResetUser";
import { smtpTest } from "./smtpTest";

const RENDERERS = {
  depositPendingAdmin,
  depositApprovedUser,
  depositRejectedUser,
  withdrawalPendingAdmin,
  withdrawalApprovedUser,
  withdrawalRejectedUser,
  passwordResetUser,
  smtpTest,
} satisfies {
  [K in TemplateKey]: (data: TemplateData[K]) => RenderedTemplate;
};

export function renderTemplate<T extends TemplateKey>(
  template: T,
  data: TemplateData[T],
): RenderedTemplate {
  const renderer = RENDERERS[template] as (d: TemplateData[T]) => RenderedTemplate;
  return renderer(data);
}

import type { RenderedTemplate, TemplateData, TemplateKey } from "../types";
import { depositPendingAdmin } from "./depositPendingAdmin";
import { depositApprovedUser } from "./depositApprovedUser";
import { depositRejectedUser } from "./depositRejectedUser";
import { withdrawalPendingAdmin } from "./withdrawalPendingAdmin";
import { withdrawalApprovedUser } from "./withdrawalApprovedUser";
import { withdrawalRejectedUser } from "./withdrawalRejectedUser";
import { passwordResetUser } from "./passwordResetUser";
import { smtpTest } from "./smtpTest";
import { newSignupAdmin } from "./newSignupAdmin";
import { kycSubmittedAdmin } from "./kycSubmittedAdmin";
import { conciergeRequestAdmin } from "./conciergeRequestAdmin";
import { transferRequestAdmin } from "./transferRequestAdmin";
import { cardApplicationAdmin } from "./cardApplicationAdmin";
import { kycApprovedUser } from "./kycApprovedUser";
import { kycRejectedUser } from "./kycRejectedUser";
import { merchantDepositAdmin } from "./merchantDepositAdmin";
import { merchantDepositInstructionsUser } from "./merchantDepositInstructionsUser";
import { supportTicketAdmin } from "./supportTicketAdmin";
import { supportReplyUser } from "./supportReplyUser";
import { paymentLinkClient } from "./paymentLinkClient";
import { paymentLinkSubmittedAdmin } from "./paymentLinkSubmittedAdmin";
import { loanApplicationAdmin } from "./loanApplicationAdmin";
import { loanStatusUser } from "./loanStatusUser";

const RENDERERS = {
  depositPendingAdmin,
  depositApprovedUser,
  depositRejectedUser,
  withdrawalPendingAdmin,
  withdrawalApprovedUser,
  withdrawalRejectedUser,
  passwordResetUser,
  smtpTest,
  newSignupAdmin,
  kycSubmittedAdmin,
  conciergeRequestAdmin,
  transferRequestAdmin,
  cardApplicationAdmin,
  kycApprovedUser,
  kycRejectedUser,
  merchantDepositAdmin,
  merchantDepositInstructionsUser,
  supportTicketAdmin,
  supportReplyUser,
  paymentLinkClient,
  paymentLinkSubmittedAdmin,
  loanApplicationAdmin,
  loanStatusUser,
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

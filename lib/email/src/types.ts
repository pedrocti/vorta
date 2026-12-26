import type { Logger as PinoLogger } from "pino";

// Minimal logger shape — accepts pino, child loggers, req.log, etc.
export type Logger = Pick<PinoLogger, "info" | "warn" | "error" | "debug">;

export type SendResult =
  | { success: true; messageId: string }
  | { success: false; error: string };

export type TemplateKey =
  | "depositPendingAdmin"
  | "depositApprovedUser"
  | "depositRejectedUser"
  | "withdrawalPendingAdmin"
  | "withdrawalApprovedUser"
  | "withdrawalRejectedUser"
  | "passwordResetUser"
  | "smtpTest"
  | "newSignupAdmin"
  | "kycSubmittedAdmin"
  | "conciergeRequestAdmin"
  | "transferRequestAdmin"
  | "cardApplicationAdmin"
  | "kycApprovedUser"
  | "kycRejectedUser"
  | "merchantDepositAdmin"
  | "merchantDepositInstructionsUser"
  | "supportTicketAdmin"
  | "supportReplyUser"
  | "paymentLinkClient"
  | "paymentLinkSubmittedAdmin"
  | "loanApplicationAdmin"
  | "loanStatusUser";

export interface TemplateData {
  merchantDepositAdmin: {
    event: "REQUESTED" | "PAID";
    userName: string;
    userEmail: string;
    amount: string;
    currency: string;
    paymentReference?: string | null;
    note?: string | null;
    adminUrl: string;
  };
  merchantDepositInstructionsUser: {
    userName: string;
    amount: string;
    currency: string;
    merchantName: string;
    merchantDetails: string;
    instructions: string;
    depositUrl: string;
  };
  depositPendingAdmin: {
    userName: string;
    userEmail: string;
    asset: string;
    network: string;
    address: string;
    sessionId: string;
    confirmedAt: Date;
    txHash?: string | null;
    userNote?: string | null;
    adminUrl: string;
  };
  depositApprovedUser: {
    userName: string;
    /** The amount credited to the wallet, in creditedCurrency. */
    amount: string;
    creditedCurrency: string;
    /** The asset the user deposited. */
    asset: string;
    network: string;
    /** Set when the deposit was converted to USD at approval. */
    originalAmount?: string | null;
    usdRate?: string | null;
    dashboardUrl: string;
    note?: string | null;
  };
  depositRejectedUser: {
    userName: string;
    asset: string;
    network: string;
    reason: string;
    supportUrl: string;
  };
  withdrawalPendingAdmin: {
    userName: string;
    userEmail: string;
    asset: string;
    network: string;
    destinationAddress: string;
    amount: string;
    reference: string;
    withdrawalId: string;
    submittedAt: Date;
    adminUrl: string;
  };
  withdrawalApprovedUser: {
    userName: string;
    amount: string;
    asset: string;
    network: string;
    destinationAddress: string;
    txHash: string;
    adminNotes?: string | null;
    dashboardUrl: string;
  };
  withdrawalRejectedUser: {
    userName: string;
    amount: string;
    asset: string;
    network: string;
    reason: string;
    supportUrl: string;
  };
  passwordResetUser: {
    userName: string;
    resetUrl: string;
  };
  smtpTest: {
    triggeredBy: string;
    triggeredAt: Date;
  };
  newSignupAdmin: {
    userName: string;
    userEmail: string;
    signupAt: Date;
    adminUrl: string;
  };
  kycSubmittedAdmin: {
    userName: string;
    userEmail: string;
    submittedAt: Date;
    adminUrl: string;
  };
  conciergeRequestAdmin: {
    userName: string;
    userEmail: string;
    category: string;
    summary: string;
    submittedAt: Date;
    adminUrl: string;
  };
  transferRequestAdmin: {
    userName: string;
    userEmail: string;
    sourceCurrency: string;
    sourceAmount: string;
    destinationType: string;
    submittedAt: Date;
    adminUrl: string;
  };
  cardApplicationAdmin: {
    userName: string;
    userEmail: string;
    cardholderName: string;
    submittedAt: Date;
    adminUrl: string;
  };
  kycApprovedUser: {
    userName: string;
    dashboardUrl: string;
  };
  kycRejectedUser: {
    userName: string;
    reason: string;
    supportUrl: string;
  };
  supportTicketAdmin: {
    event: "NEW" | "REPLY";
    reference: string;
    userName: string;
    userEmail: string;
    category: string;
    subject: string;
    message: string;
    adminUrl: string;
  };
  supportReplyUser: {
    userName: string;
    reference: string;
    subject: string;
    message: string;
    resolved: boolean;
    ticketUrl: string;
  };
  paymentLinkClient: {
    clientName: string;
    reference: string;
    title: string;
    amount: string;
    currency: string;
    expiresAt: string;
    payUrl: string;
  };
  loanApplicationAdmin: {
    reference: string;
    userName: string;
    userEmail: string;
    loanType: string;
    amount: string;
    termMonths: number;
    adminUrl: string;
  };
  loanStatusUser: {
    userName: string;
    reference: string;
    amount: string;
    status: string;
    note: string | null;
    url: string;
  };
  paymentLinkSubmittedAdmin: {
    reference: string;
    title: string;
    clientName: string;
    amount: string;
    currency: string;
    payerReference: string;
    payerNote: string | null;
    adminUrl: string;
  };
}

export interface RenderedTemplate {
  subject: string;
  html: string;
  text: string;
}

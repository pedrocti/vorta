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
  | "smtpTest";

export interface TemplateData {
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
    amount: string;
    asset: string;
    network: string;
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
}

export interface RenderedTemplate {
  subject: string;
  html: string;
  text: string;
}

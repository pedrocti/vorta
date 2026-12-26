import { renderTemplate } from "./templates";
import type { TemplateData, TemplateKey } from "./types";

// Every email Vorta sends: when, to whom, from which template file, with sample
// data so admins can preview each one exactly as it renders.
export type EmailArea =
  | "Account" | "Deposits" | "Withdrawals" | "KYC" | "Transfers" | "Concierge"
  | "Cards" | "Support" | "Payment links" | "Loans" | "System";

export interface CatalogEntry<K extends TemplateKey = TemplateKey> {
  key: K;
  name: string;
  area: EmailArea;
  audience: "USER" | "ADMIN";
  trigger: string;
  file: string;
  sample: TemplateData[K];
}

const SAMPLE_DATE = new Date("2026-12-26T09:30:00Z");
const SITE = "https://vortahive.com";

function entry<K extends TemplateKey>(key: K, meta: Omit<CatalogEntry<K>, "key" | "file" | "sample">, sample: TemplateData[K]): CatalogEntry<K> {
  return { key, file: `lib/email/src/templates/${key}.ts`, sample, ...meta };
}

export const EMAIL_CATALOG: CatalogEntry[] = [
  entry("passwordResetUser", { name: "Password reset / set password", area: "Account", audience: "USER",
    trigger: "A user taps Forgot password, or an admin creates an account (the set-password link)." },
    { userName: "Ada", resetUrl: `${SITE}/reset-password?token=rst_sample` }),
  entry("newSignupAdmin", { name: "New sign-up", area: "Account", audience: "ADMIN",
    trigger: "Someone registers a new account." },
    { userName: "Ada Okoro", userEmail: "ada@example.com", signupAt: SAMPLE_DATE, adminUrl: `${SITE}/admin/users` }),

  entry("depositPendingAdmin", { name: "Crypto deposit to review", area: "Deposits", audience: "ADMIN",
    trigger: "A user confirms they've sent a crypto deposit." },
    { userName: "Ada Okoro", userEmail: "ada@example.com", asset: "USDT", network: "TRC20", address: "TQ7x…9kP2", sessionId: "dep_sample", confirmedAt: SAMPLE_DATE, txHash: "a1b2c3…f9", userNote: "Sent from Binance", adminUrl: `${SITE}/admin/deposits` }),
  entry("depositApprovedUser", { name: "Deposit approved", area: "Deposits", audience: "USER",
    trigger: "An admin approves a crypto or merchant deposit." },
    { userName: "Ada", amount: "500.00", creditedCurrency: "USD", asset: "USDT", network: "TRC20", originalAmount: null, usdRate: null, dashboardUrl: `${SITE}/dashboard`, note: null }),
  entry("depositRejectedUser", { name: "Deposit rejected", area: "Deposits", audience: "USER",
    trigger: "An admin rejects a crypto or merchant deposit." },
    { userName: "Ada", asset: "USDT", network: "TRC20", reason: "We couldn't find this transaction on the network.", supportUrl: `${SITE}/support` }),
  entry("merchantDepositAdmin", { name: "Merchant deposit update", area: "Deposits", audience: "ADMIN",
    trigger: "A user requests a merchant deposit, and again when they mark it as paid." },
    { event: "PAID", userName: "Ada Okoro", userEmail: "ada@example.com", amount: "1,000.00", currency: "USD", paymentReference: "ZELLE-55821", note: null, adminUrl: `${SITE}/admin/merchant-deposits` }),
  entry("merchantDepositInstructionsUser", { name: "Merchant deposit instructions", area: "Deposits", audience: "USER",
    trigger: "An admin sends payment instructions for a merchant deposit." },
    { userName: "Ada", amount: "1,000.00", currency: "USD", merchantName: "Vorta Payments LLC", merchantDetails: "Zelle: pay@vortahive.com", instructions: "Use your reference as the memo.", depositUrl: `${SITE}/deposit` }),

  entry("withdrawalPendingAdmin", { name: "Withdrawal to review", area: "Withdrawals", audience: "ADMIN",
    trigger: "A user requests a withdrawal." },
    { userName: "Ada Okoro", userEmail: "ada@example.com", asset: "USDT", network: "TRC20", destinationAddress: "TQ7x…9kP2", amount: "200.00", reference: "WD-104233", withdrawalId: "wd_sample", submittedAt: SAMPLE_DATE, adminUrl: `${SITE}/admin/withdrawals` }),
  entry("withdrawalApprovedUser", { name: "Withdrawal sent", area: "Withdrawals", audience: "USER",
    trigger: "An admin approves a withdrawal." },
    { userName: "Ada", amount: "200.00", asset: "USDT", network: "TRC20", destinationAddress: "TQ7x…9kP2", txHash: "a1b2c3…f9", adminNotes: null, dashboardUrl: `${SITE}/dashboard` }),
  entry("withdrawalRejectedUser", { name: "Withdrawal rejected", area: "Withdrawals", audience: "USER",
    trigger: "An admin rejects a withdrawal (the money returns to the balance)." },
    { userName: "Ada", amount: "200.00", asset: "USDT", network: "TRC20", reason: "The destination address is on the wrong network.", supportUrl: `${SITE}/support` }),

  entry("kycSubmittedAdmin", { name: "KYC to review", area: "KYC", audience: "ADMIN",
    trigger: "A user submits identity verification." },
    { userName: "Ada Okoro", userEmail: "ada@example.com", submittedAt: SAMPLE_DATE, adminUrl: `${SITE}/admin/kyc` }),
  entry("kycApprovedUser", { name: "KYC approved", area: "KYC", audience: "USER",
    trigger: "An admin approves a user's verification." },
    { userName: "Ada", dashboardUrl: `${SITE}/dashboard` }),
  entry("kycRejectedUser", { name: "KYC rejected", area: "KYC", audience: "USER",
    trigger: "An admin rejects a user's verification." },
    { userName: "Ada", reason: "The photo of your ID was blurry. Please upload a clearer one.", supportUrl: `${SITE}/support` }),

  entry("transferRequestAdmin", { name: "Transfer request", area: "Transfers", audience: "ADMIN",
    trigger: "A user starts a bank or external transfer." },
    { userName: "Ada Okoro", userEmail: "ada@example.com", sourceCurrency: "USD", sourceAmount: "350.00", destinationType: "US_BANK", submittedAt: SAMPLE_DATE, adminUrl: `${SITE}/admin/transfers` }),

  entry("conciergeRequestAdmin", { name: "Concierge request", area: "Concierge", audience: "ADMIN",
    trigger: "A user submits a concierge request (gift, flight, ticket, bill)." },
    { userName: "Ada Okoro", userEmail: "ada@example.com", category: "FLIGHT", summary: "Lagos → London, 14 Jan, economy", submittedAt: SAMPLE_DATE, adminUrl: `${SITE}/admin/concierge` }),

  entry("cardApplicationAdmin", { name: "Card application", area: "Cards", audience: "ADMIN",
    trigger: "A user applies for a card." },
    { userName: "Ada Okoro", userEmail: "ada@example.com", cardholderName: "ADA OKORO", submittedAt: SAMPLE_DATE, adminUrl: `${SITE}/admin/cards` }),

  entry("supportTicketAdmin", { name: "Support ticket", area: "Support", audience: "ADMIN",
    trigger: "A user opens a ticket, and each time they reply." },
    { event: "NEW", reference: "SUP-20931", userName: "Ada Okoro", userEmail: "ada@example.com", category: "Deposits", subject: "Deposit not showing", message: "I sent 500 USDT an hour ago and it isn't in my balance yet.", adminUrl: `${SITE}/admin/support` }),
  entry("supportReplyUser", { name: "Support reply", area: "Support", audience: "USER",
    trigger: "An admin replies to a ticket (or resolves it)." },
    { userName: "Ada", reference: "SUP-20931", subject: "Deposit not showing", message: "Thanks for waiting. Your deposit is now in your balance.", resolved: true, ticketUrl: `${SITE}/support` }),

  entry("paymentLinkClient", { name: "Payment link", area: "Payment links", audience: "USER",
    trigger: "An admin creates a payment link and chooses to email it to the client." },
    { clientName: "Ada", reference: "PL-30219", title: "Concierge: London flight", amount: "1,240.00", currency: "USD", expiresAt: "30 Dec 2026, 18:00", payUrl: `${SITE}/pay/sample` }),
  entry("paymentLinkSubmittedAdmin", { name: "Payment link paid", area: "Payment links", audience: "ADMIN",
    trigger: "A client marks a payment link as paid." },
    { reference: "PL-30219", title: "Concierge: London flight", clientName: "Ada Okoro", amount: "1,240.00", currency: "USD", payerReference: "ZELLE-77310", payerNote: null, adminUrl: `${SITE}/admin/payment-links` }),

  entry("loanApplicationAdmin", { name: "Loan application", area: "Loans", audience: "ADMIN",
    trigger: "A user applies for a personal or business loan." },
    { reference: "LN-104233", userName: "Ada Okoro", userEmail: "ada@example.com", loanType: "PERSONAL", amount: "50,000.00", termMonths: 12, adminUrl: `${SITE}/admin/loans` }),
  entry("loanStatusUser", { name: "Loan status update", area: "Loans", audience: "USER",
    trigger: "An admin changes a loan application's status." },
    { userName: "Ada", reference: "LN-104233", amount: "50,000.00", status: "CONTACTED", note: "We'll call you tomorrow between 10am and 12pm.", url: `${SITE}/loans` }),

  entry("smtpTest", { name: "Test email", area: "System", audience: "ADMIN",
    trigger: "An admin taps Send test email in Email Settings." },
    { triggeredBy: "admin@vortahive.com", triggeredAt: SAMPLE_DATE }),
];

export function renderCatalogEntry(e: CatalogEntry) {
  return renderTemplate(e.key, e.sample as never);
}

import { cn } from "@/lib/utils";

export const EMPLOYMENT = [
  ["EMPLOYED", "Employed"], ["SELF_EMPLOYED", "Self-employed"], ["BUSINESS_OWNER", "Business owner"],
  ["STUDENT", "Student"], ["UNEMPLOYED", "Unemployed"], ["RETIRED", "Retired"],
] as const;
export const INCOME = [
  ["UNDER_1K", "Under $1,000"], ["1K_3K", "$1,000 – $3,000"], ["3K_5K", "$3,000 – $5,000"],
  ["5K_10K", "$5,000 – $10,000"], ["OVER_10K", "Over $10,000"],
] as const;
export const REVENUE = [
  ["UNDER_5K", "Under $5,000"], ["5K_20K", "$5,000 – $20,000"], ["20K_50K", "$20,000 – $50,000"],
  ["50K_100K", "$50,000 – $100,000"], ["OVER_100K", "Over $100,000"],
] as const;
export const BIZ_YEARS = [["UNDER_1", "Less than 1 year"], ["1_3", "1 – 3 years"], ["3_5", "3 – 5 years"], ["OVER_5", "More than 5 years"]] as const;
export const TERMS = [3, 6, 12, 18, 24, 36, 48, 60] as const;
export const LIMITS = { PERSONAL: { min: 50_000, max: 1_000_000 }, BUSINESS: { min: 500_000, max: 10_000_000 } } as const;

export const label = (list: readonly (readonly [string, string])[], v: string | null | undefined) => list.find(([k]) => k === v)?.[1] ?? "—";
export const usd = (v: string | number) => `$${Number(v).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

export const LOAN_STATUS: Record<string, { label: string; tone: string; blurb: string }> = {
  SUBMITTED: { label: "Submitted", tone: "bg-primary/10 border-primary/30 text-primary", blurb: "We've received your application and will review it soon." },
  IN_REVIEW: { label: "In review", tone: "bg-warning/10 border-warning/30 text-warning", blurb: "Our team is reviewing your application." },
  CONTACTED: { label: "We'll contact you", tone: "bg-warning/10 border-warning/30 text-warning", blurb: "Our team is reaching out to you about the next step." },
  APPROVED: { label: "Approved in principle", tone: "bg-success/10 border-success/30 text-success", blurb: "Approved in principle. Our team will go through the next steps with you before anything is final." },
  DECLINED: { label: "Not approved", tone: "bg-danger/10 border-danger/30 text-danger", blurb: "This application wasn't approved." },
  WITHDRAWN: { label: "Withdrawn", tone: "bg-muted border-border text-muted-foreground", blurb: "You withdrew this application." },
};

export function LoanStatusPill({ status, className }: { status: string; className?: string }) {
  const m = LOAN_STATUS[status] ?? { label: status, tone: "bg-muted border-border text-muted-foreground" };
  return <span className={cn("inline-flex items-center text-[10px] uppercase tracking-[0.1em] px-2 py-0.5 rounded-full border font-medium whitespace-nowrap", m.tone, className)}>{m.label}</span>;
}

export const NO_FEE_NOTICE = "Vorta never charges a fee to apply for, process or release a loan. If anyone asks you to pay to receive a loan, don't pay, and contact support@vortahive.com.";

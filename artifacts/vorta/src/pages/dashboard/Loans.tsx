import { Link } from "wouter";
import { format } from "date-fns";
import { User, Storefront, CaretRight, ShieldCheck } from "@phosphor-icons/react";
import { useListMyLoanApplications } from "@workspace/api-client-react";
import { IconChip, surface } from "@/components/home/HomeParts";
import { StepHeader } from "@/components/deposit/DepositParts";
import { Skeleton } from "@/components/ui/skeleton";
import { LoanStatusPill, usd, NO_FEE_NOTICE, LIMITS } from "@/components/loans/LoanParts";
import { cn } from "@/lib/utils";

const OPTIONS = [
  { type: "personal", title: "Personal loan", sub: `For you or your family · ${usd(LIMITS.PERSONAL.min)} to ${usd(LIMITS.PERSONAL.max)}`, icon: User },
  { type: "business", title: "Business loan", sub: `For your company · ${usd(LIMITS.BUSINESS.min)} to ${usd(LIMITS.BUSINESS.max)}`, icon: Storefront },
];

export default function Loans() {
  const { data, isLoading } = useListMyLoanApplications();
  const apps = data?.applications ?? [];

  return (
    <div className="max-w-xl mx-auto page-enter">
      <StepHeader back="/dashboard" backLabel="Back to dashboard" title="Loans"
        sub="Apply for a personal or business loan. Every application is reviewed by our team, who will contact you about the next step." />

      <div className={cn(surface, "p-2")} role="list" aria-label="Loan types">
        {OPTIONS.map((o, i) => (
          <Link key={o.type} href={`/loans/apply/${o.type}`} role="listitem"
            className={cn("w-full flex items-center gap-4 px-3.5 py-3.5 rounded-[20px] transition-colors hover:bg-white/[0.035]", i > 0 && "border-t border-white/[0.04] rounded-t-none")}>
            <IconChip icon={o.icon} tone={i === 0 ? "gold" : "plain"} size={48} />
            <span className="flex-1 min-w-0">
              <span className="block text-[15.5px] font-medium text-foreground">{o.title}</span>
              <span className="block text-[12.5px] text-muted-foreground mt-0.5 truncate">{o.sub}</span>
            </span>
            <CaretRight size={18} className="text-muted-foreground shrink-0" />
          </Link>
        ))}
      </div>

      <p className="text-[12px] text-muted-foreground mt-3 px-1">
        Applying is free and doesn't mean a loan is approved. <Link href="/loans/terms" className="text-primary hover:underline">Loan application terms</Link> apply.
      </p>

      <h2 className="text-[15px] font-semibold text-foreground mt-8 mb-3 px-1">Your applications</h2>
      {isLoading ? (
        <Skeleton className="h-20 w-full rounded-[22px]" />
      ) : apps.length === 0 ? (
        <div className={cn(surface, "p-6 text-center text-[13.5px] text-muted-foreground")}>You haven't applied for a loan yet.</div>
      ) : (
        <div className={cn(surface, "p-2")}>
          {apps.map((a, i) => (
            <Link key={a.id} href={`/loans/${a.id}`}
              className={cn("flex items-center gap-3 px-3.5 py-3.5 rounded-[18px] hover:bg-white/[0.035] transition-colors", i > 0 && "border-t border-white/[0.04] rounded-t-none")}>
              <span className="flex-1 min-w-0">
                <span className="block text-[14.5px] font-medium text-foreground">{a.loanType === "BUSINESS" ? "Business" : "Personal"} loan · {usd(a.amount)}</span>
                <span className="block text-[12px] text-muted-foreground mt-0.5">{a.reference} · {format(new Date(a.createdAt), "MMM d, yyyy")}</span>
              </span>
              <LoanStatusPill status={a.status} />
              <CaretRight size={16} className="text-muted-foreground shrink-0" />
            </Link>
          ))}
        </div>
      )}

      <p className="flex items-start gap-2 text-[12px] text-muted-foreground mt-6 px-1">
        <ShieldCheck size={16} weight="duotone" className="text-primary shrink-0 mt-0.5" />{NO_FEE_NOTICE}
      </p>
    </div>
  );
}

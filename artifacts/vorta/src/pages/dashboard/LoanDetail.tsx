import { useState } from "react";
import { useParams } from "wouter";
import { format } from "date-fns";
import { CheckCircle, CircleNotch } from "@phosphor-icons/react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { useGetMyLoanApplication, useWithdrawLoanApplication, getGetMyLoanApplicationQueryKey, getListMyLoanApplicationsQueryKey } from "@workspace/api-client-react";
import { StepHeader } from "@/components/deposit/DepositParts";
import { surface } from "@/components/home/HomeParts";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { LoanStatusPill, LOAN_STATUS, EMPLOYMENT, INCOME, REVENUE, BIZ_YEARS, label, usd, NO_FEE_NOTICE } from "@/components/loans/LoanParts";
import { cn } from "@/lib/utils";

const Row = ({ k, v }: { k: string; v: React.ReactNode }) => (
  <div className="flex justify-between gap-4 py-2.5 text-[13.5px] border-b border-white/[0.05] last:border-0">
    <span className="text-muted-foreground">{k}</span><span className="text-right text-foreground min-w-0 break-words">{v}</span>
  </div>
);

export default function LoanDetail() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const { data: a, isLoading } = useGetMyLoanApplication(id!);
  const withdrawMut = useWithdrawLoanApplication();
  const [confirm, setConfirm] = useState(false);
  const justSubmitted = new URLSearchParams(window.location.search).get("submitted") === "1";

  if (isLoading || !a) return <div className="max-w-xl mx-auto space-y-4"><Skeleton className="h-12 w-60" /><Skeleton className="h-64 w-full rounded-[22px]" /></div>;
  const open = ["SUBMITTED", "IN_REVIEW", "CONTACTED"].includes(a.status);

  const withdraw = () => withdrawMut.mutate({ id: a.id }, {
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: getGetMyLoanApplicationQueryKey(a.id) });
      qc.invalidateQueries({ queryKey: getListMyLoanApplicationsQueryKey() });
      toast.success("Application withdrawn"); setConfirm(false);
    },
    onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Couldn't withdraw it"),
  });

  return (
    <div className="max-w-xl mx-auto page-enter space-y-4">
      <StepHeader back="/loans" backLabel="Back to loans" title={`${a.loanType === "BUSINESS" ? "Business" : "Personal"} loan`} sub={`${a.reference} · applied ${format(new Date(a.createdAt), "MMM d, yyyy")}`} />

      {justSubmitted && a.status === "SUBMITTED" && (
        <div className={cn(surface, "p-6 text-center space-y-2")}>
          <CheckCircle size={44} weight="duotone" className="mx-auto text-success" />
          <h2 className="text-[17px] font-semibold">Application received</h2>
          <p className="text-[13.5px] text-muted-foreground">Thanks. Your application is subject to approval. Our team will review it and contact you about the next step.</p>
        </div>
      )}

      <div className={cn(surface, "p-5 space-y-3")}>
        <div className="flex items-center justify-between gap-3">
          <span className="font-mono text-[24px] font-bold text-foreground">{usd(a.amount)}</span>
          <LoanStatusPill status={a.status} />
        </div>
        <p className="text-[13px] text-muted-foreground">{LOAN_STATUS[a.status]?.blurb}</p>
        {a.userNote && <div className="rounded-2xl bg-white/[0.04] p-3.5 text-[13.5px] text-foreground whitespace-pre-line"><span className="block text-[11px] uppercase tracking-[0.12em] text-muted-foreground mb-1">Message from Vorta</span>{a.userNote}</div>}
      </div>

      <div className={cn(surface, "p-5")}>
        <Row k="Repay over" v={`${a.termMonths} months`} />
        <Row k="Purpose" v={a.purpose} />
        {a.loanType === "BUSINESS" ? (
          <>
            <Row k="Business" v={a.businessName} />
            {a.businessRegistration && <Row k="Registration" v={a.businessRegistration} />}
            <Row k="Running for" v={label(BIZ_YEARS, a.businessYears)} />
            <Row k="Monthly revenue" v={label(REVENUE, a.monthlyRevenueBand)} />
          </>
        ) : (
          <>
            <Row k="Employment" v={label(EMPLOYMENT, a.employmentStatus)} />
            <Row k="Monthly income" v={label(INCOME, a.monthlyIncomeBand)} />
          </>
        )}
        <Row k="Contact by" v={a.preferredContact === "EMAIL" ? "Email" : `${a.preferredContact === "PHONE" ? "Phone call" : "WhatsApp"} · ${a.contactPhone}`} />
      </div>

      {open && (confirm ? (
        <div className={cn(surface, "p-5 space-y-3")}>
          <p className="text-[13.5px]">Withdraw this application? You can apply again later.</p>
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1 rounded-full" onClick={() => setConfirm(false)}>Keep it</Button>
            <Button variant="destructive" className="flex-1 rounded-full" onClick={withdraw} disabled={withdrawMut.isPending}>
              {withdrawMut.isPending ? <CircleNotch size={16} className="animate-spin" /> : "Withdraw"}
            </Button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setConfirm(true)} className="w-full text-center text-[13px] text-muted-foreground hover:text-danger py-2">Withdraw application</button>
      ))}

      <p className="text-[12px] text-muted-foreground px-1">{NO_FEE_NOTICE}</p>
    </div>
  );
}

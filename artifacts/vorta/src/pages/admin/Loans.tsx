import { useState } from "react";
import { Link } from "wouter";
import { formatDistanceToNow } from "date-fns";
import { Landmark, ArrowRight } from "lucide-react";
import { useAdminListLoanApplications, useAdminListFeatures, useAdminSetFeature, getAdminListFeaturesQueryKey, getGetFeaturesQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { LoanStatusPill, usd } from "@/components/loans/LoanParts";
import { cn } from "@/lib/utils";

const TABS = [
  { key: "open", label: "Open" }, { key: "SUBMITTED", label: "New" }, { key: "CONTACTED", label: "Contacted" },
  { key: "APPROVED", label: "Approved" }, { key: "DECLINED", label: "Declined" }, { key: "all", label: "All" },
];

export default function AdminLoans() {
  const [tab, setTab] = useState("open");
  const { data, isLoading } = useAdminListLoanApplications({ status: tab });
  const c = data?.counts ?? {};
  const count = (k: string) => k === "open" ? (c["SUBMITTED"] ?? 0) + (c["IN_REVIEW"] ?? 0) + (c["CONTACTED"] ?? 0) : k === "all" ? undefined : c[k];
  return (
    <div className="space-y-6 page-enter">
      <PageHeader title="Loan Applications" description="Review personal and business loan applications and record the outcome. Applicants are emailed when the status changes." />
      <LoansSwitch />
      <div className="flex gap-1.5 overflow-x-auto pb-1" role="tablist">
        {TABS.map((t) => {
          const n = count(t.key);
          return (
            <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
              className={cn("shrink-0 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium border transition-colors",
                tab === t.key ? "bg-primary text-primary-foreground border-primary" : "border-border/60 text-muted-foreground hover:text-foreground")}>
              {t.label}{n ? <span className="ml-1.5 opacity-80">{n}</span> : null}
            </button>
          );
        })}
      </div>
      <Card className="bg-card/50 backdrop-blur-sm border-border/50"><CardContent className="p-0">
        {isLoading ? <div className="p-4 space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14 w-full" />)}</div>
        : !data?.applications.length ? <EmptyState icon={Landmark} title="No applications here" description="New applications show up here." />
        : (
          <ul className="divide-y divide-border/50">
            {data.applications.map((a) => (
              <li key={a.id}>
                <Link href={`/admin/loans/${a.id}`} className="flex items-center gap-4 p-4 hover:bg-white/[0.02] transition-colors">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-[11px] text-muted-foreground">{a.reference}</span>
                      <LoanStatusPill status={a.status} />
                      <span className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground">{a.loanType === "BUSINESS" ? "Business" : "Personal"}</span>
                    </div>
                    <div className="text-sm font-medium mt-1 truncate">{a.user.name || a.user.email}{a.businessName ? ` · ${a.businessName}` : ""}</div>
                    <div className="text-[12px] text-muted-foreground mt-0.5">{a.termMonths} months · KYC {a.user.kycStatus.toLowerCase()} · {formatDistanceToNow(new Date(a.createdAt), { addSuffix: true })}</div>
                  </div>
                  <div className="font-mono text-sm font-semibold shrink-0">{usd(a.amount)}</div>
                  <ArrowRight className="w-4 h-4 text-muted-foreground shrink-0" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent></Card>
    </div>
  );
}

// Shows or hides Loans for every user. Off: the menu items disappear, the loan
// pages say loans aren't available, and the server refuses new applications.
// Applications already submitted can still be reviewed here.
function LoansSwitch() {
  const qc = useQueryClient();
  const { data } = useAdminListFeatures();
  const set = useAdminSetFeature();
  const f = data?.features.find((x) => x.key === "loans");
  if (!f) return null;
  const toggle = (enabled: boolean) => {
    set.mutate({ key: "loans", data: { enabled } }, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getAdminListFeaturesQueryKey() });
        qc.invalidateQueries({ queryKey: getGetFeaturesQueryKey() });
        toast.success(enabled ? "Loans are now visible to users" : "Loans are now hidden from users");
      },
      onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Couldn't change the setting"),
    });
  };
  return (
    <Card className={cn("border-border/50", f.enabled ? "bg-card/50" : "bg-destructive/[0.06] border-destructive/30")}>
      <CardContent className="p-4 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="text-sm font-medium">Loans on the user dashboard: {f.enabled ? "On" : "Off"}</div>
          <div className="text-xs text-muted-foreground mt-0.5">
            {f.enabled
              ? "Users can see Loans and apply. Turn off to hide it and stop new applications."
              : "Hidden from users and closed to new applications. Existing applications below can still be reviewed."}
            {f.updatedBy && f.updatedAt && <> · Changed by {f.updatedBy}, {formatDistanceToNow(new Date(f.updatedAt), { addSuffix: true })}</>}
          </div>
        </div>
        <Switch checked={f.enabled} disabled={set.isPending} onCheckedChange={toggle} aria-label="Show Loans to users" />
      </CardContent>
    </Card>
  );
}

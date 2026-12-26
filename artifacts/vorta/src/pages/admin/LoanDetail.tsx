import { useState } from "react";
import { useLocation, useParams } from "wouter";
import { format } from "date-fns";
import { ArrowLeft, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { useAdminGetLoanApplication, useAdminSetLoanStatus, getAdminGetLoanApplicationQueryKey, getAdminListLoanApplicationsQueryKey } from "@workspace/api-client-react";
import type { LoanStatusInput } from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { LoanStatusPill, EMPLOYMENT, INCOME, REVENUE, BIZ_YEARS, label, usd } from "@/components/loans/LoanParts";
import { cn } from "@/lib/utils";

const Row = ({ k, children }: { k: string; children: React.ReactNode }) => (
  <div className="grid grid-cols-[150px_1fr] gap-3 py-2 text-[13px] border-b border-border/40 last:border-0">
    <span className="text-muted-foreground">{k}</span><span className="min-w-0 break-words">{children}</span>
  </div>
);
const ACTIONS: { status: LoanStatusInput["status"]; label: string }[] = [
  { status: "IN_REVIEW", label: "In review" }, { status: "CONTACTED", label: "Contacted" },
  { status: "APPROVED", label: "Approve in principle" }, { status: "DECLINED", label: "Decline" },
];

export default function AdminLoanDetail() {
  const { id } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const qc = useQueryClient();
  const { data: a, isLoading } = useAdminGetLoanApplication(id!);
  const setMut = useAdminSetLoanStatus();
  const [status, setStatus] = useState<LoanStatusInput["status"] | null>(null);
  const [userNote, setUserNote] = useState("");
  const [adminNote, setAdminNote] = useState("");

  if (isLoading || !a) return <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-64 w-full" /></div>;
  const closed = a.status === "WITHDRAWN";

  const save = () => {
    if (!status) { toast.error("Choose a status"); return; }
    if (status === "DECLINED" && userNote.trim().length < 3) { toast.error("Tell the applicant briefly why"); return; }
    setMut.mutate({ id: a.id, data: { status, userNote: userNote.trim() || null, adminNote: adminNote.trim() || null } }, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getAdminGetLoanApplicationQueryKey(a.id) });
        qc.invalidateQueries({ queryKey: getAdminListLoanApplicationsQueryKey() });
        toast.success("Application updated; the applicant has been emailed"); setStatus(null); setUserNote(""); setAdminNote("");
      },
      onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Couldn't update it"),
    });
  };

  return (
    <div className="space-y-6 page-enter max-w-3xl">
      <Button variant="ghost" size="sm" onClick={() => setLocation("/admin/loans")}><ArrowLeft className="w-4 h-4 mr-1" /> Loan applications</Button>
      <PageHeader title={`${a.loanType === "BUSINESS" ? "Business" : "Personal"} loan · ${usd(a.amount)}`} description={`${a.reference} · ${a.user.name || a.user.email}`} actions={<LoanStatusPill status={a.status} />} />

      <Card className="bg-card/50 border-border/50"><CardContent className="p-5">
        <div className="text-sm font-semibold mb-2">Application</div>
        <Row k="Amount">{usd(a.amount)} over {a.termMonths} months</Row>
        <Row k="Purpose"><span className="whitespace-pre-line">{a.purpose}</span></Row>
        {a.loanType === "BUSINESS" ? (
          <>
            <Row k="Business">{a.businessName}</Row>
            <Row k="Registration">{a.businessRegistration || "—"}</Row>
            <Row k="Running for">{label(BIZ_YEARS, a.businessYears)}</Row>
            <Row k="Monthly revenue">{label(REVENUE, a.monthlyRevenueBand)}</Row>
          </>
        ) : (
          <>
            <Row k="Employment">{label(EMPLOYMENT, a.employmentStatus)}</Row>
            <Row k="Monthly income">{label(INCOME, a.monthlyIncomeBand)}</Row>
          </>
        )}
        <Row k="Applicant">{a.user.name} · {a.user.email}</Row>
        <Row k="KYC">{a.user.kycStatus}</Row>
        <Row k="Contact by">{a.preferredContact === "EMAIL" ? `Email · ${a.user.email}` : `${a.preferredContact === "PHONE" ? "Phone call" : "WhatsApp"} · ${a.contactPhone}`}</Row>
        <Row k="Terms accepted">{format(new Date(a.termsAcceptedAt), "MMM d, yyyy · HH:mm")}</Row>
        {a.userNote && <Row k="Told the applicant">{a.userNote}</Row>}
        {a.adminNote && <Row k="Internal note">{a.adminNote}</Row>}
      </CardContent></Card>

      {!closed && (
        <Card className="bg-card/50 border-border/50"><CardContent className="p-5 space-y-4">
          <div className="text-sm font-semibold">Update status</div>
          <div className="flex gap-2 flex-wrap">
            {ACTIONS.map((x) => (
              <button key={x.status} type="button" onClick={() => setStatus(x.status)} aria-pressed={status === x.status}
                className={cn("rounded-full border px-3.5 py-1.5 text-[12.5px] font-medium transition-colors",
                  status === x.status ? "border-primary bg-primary/10 text-foreground" : "border-border/60 text-muted-foreground hover:text-foreground")}>{x.label}</button>
            ))}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ln-user" className="text-[12px]">Message to the applicant <span className="text-muted-foreground font-normal">({status === "DECLINED" ? "required" : "optional"}; emailed and shown in their app)</span></Label>
            <Textarea id="ln-user" value={userNote} onChange={(e) => setUserNote(e.target.value)} className="min-h-[70px]" placeholder="e.g. We'll call you on Monday to go through the next steps." />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ln-admin" className="text-[12px]">Internal note <span className="text-muted-foreground font-normal">(admins only)</span></Label>
            <Textarea id="ln-admin" value={adminNote} onChange={(e) => setAdminNote(e.target.value)} className="min-h-[60px]" />
          </div>
          <div className="flex justify-end">
            <Button onClick={save} disabled={!status || setMut.isPending}>{setMut.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}Save</Button>
          </div>
        </CardContent></Card>
      )}

      <Card className="bg-card/50 border-border/50"><CardContent className="p-5">
        <div className="text-sm font-semibold mb-2">History</div>
        <ul className="space-y-2 text-[12.5px]">
          <li className="flex gap-3"><span className="text-muted-foreground w-[130px] shrink-0">{format(new Date(a.createdAt), "MMM d · HH:mm")}</span>Applied</li>
          {[...a.history].reverse().map((h, i) => {
            const after = (h.after ?? {}) as Record<string, unknown>;
            return <li key={i} className="flex gap-3"><span className="text-muted-foreground w-[130px] shrink-0">{format(new Date(h.at), "MMM d · HH:mm")}</span>Status → {String(after["status"] ?? "").toLowerCase().replace("_", " ")}</li>;
          })}
        </ul>
      </CardContent></Card>
    </div>
  );
}

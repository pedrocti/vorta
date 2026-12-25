import { useState } from "react";
import { Link, useParams } from "wouter";
import { format } from "date-fns";
import { ArrowLeft, Loader2, Store, ShieldCheck, Check, Clock, X } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetMyMerchantDeposit,
  useMarkMerchantDepositPaid,
  useCancelMerchantDeposit,
  getGetMyMerchantDepositQueryKey,
  getListMyMerchantDepositsQueryKey,
} from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { CopyButton } from "@/components/shared/CopyButton";
import { cn } from "@/lib/utils";

const STEPS = [
  { key: "REQUESTED", label: "Requested" },
  { key: "INSTRUCTIONS_SENT", label: "Instructions" },
  { key: "PAID", label: "Paid" },
  { key: "APPROVED", label: "Credited" },
] as const;

const errorText = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);

export default function MerchantDepositDetail() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { data: d, isLoading } = useGetMyMerchantDeposit(id!, {
    query: { queryKey: getGetMyMerchantDepositQueryKey(id!), refetchInterval: 20000 },
  });
  const paidMut = useMarkMerchantDepositPaid();
  const cancelMut = useCancelMerchantDeposit();
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: getGetMyMerchantDepositQueryKey(id!) });
    queryClient.invalidateQueries({ queryKey: getListMyMerchantDepositsQueryKey() });
  };

  if (isLoading || !d) {
    return (
      <div className="space-y-4 max-w-2xl mx-auto">
        <Skeleton className="h-6 w-24" />
        <Skeleton className="h-40 w-full rounded-xl" />
      </div>
    );
  }

  const closed = d.status === "REJECTED" || d.status === "CANCELLED";
  const stepIndex = STEPS.findIndex((s) => s.key === d.status);

  const markPaid = () => {
    if (!reference.trim()) {
      toast.error("Add the payment reference the merchant gave you");
      return;
    }
    paidMut.mutate(
      { id: d.id, data: { paymentReference: reference.trim(), note: note.trim() || null } },
      {
        onSuccess: () => { toast.success("Thanks. We're verifying your payment."); refresh(); },
        onError: (err) => toast.error(errorText(err, "Could not mark as paid")),
      },
    );
  };

  const cancel = () => {
    cancelMut.mutate({ id: d.id }, {
      onSuccess: () => { toast.success("Request cancelled"); refresh(); },
      onError: (err) => toast.error(errorText(err, "Could not cancel")),
    });
  };

  return (
    <div className="space-y-5 page-enter max-w-2xl mx-auto">
      <Button variant="ghost" size="sm" asChild className="-ml-2">
        <Link href="/deposit?method=merchant"><ArrowLeft className="w-4 h-4 mr-1" />Back</Link>
      </Button>

      <Card className="bg-card/50 backdrop-blur-sm border-border/50">
        <CardContent className="p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center">
                <Store className="w-5 h-5 text-primary" strokeWidth={1.6} />
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">Merchant deposit</div>
                <div className="text-xl font-semibold font-mono tracking-tight">{d.requestedAmount} {d.currency}</div>
              </div>
            </div>
            <StatusBadge status={d.status} />
          </div>

          {!closed && (
            <div className="grid grid-cols-4 gap-1.5">
              {STEPS.map((s, i) => (
                <div key={s.key} className="space-y-1.5">
                  <div className={cn("h-1 rounded-full", i <= stepIndex ? "bg-primary" : "bg-border")} />
                  <div className={cn("text-[10.5px]", i <= stepIndex ? "text-foreground" : "text-muted-foreground")}>{s.label}</div>
                </div>
              ))}
            </div>
          )}

          {d.status === "REQUESTED" && (
            <Notice icon={Clock}>
              Our team is finding a verified merchant for you. You'll get an email and see the details here, usually within business hours.
            </Notice>
          )}

          {d.merchantName && d.status !== "CANCELLED" && (
            <div className="rounded-xl border border-border/60 bg-secondary/20 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">Pay this merchant</div>
                  <div className="text-[15px] font-semibold text-foreground">{d.merchantName}</div>
                </div>
                {d.merchantDetails && <CopyButton value={d.merchantDetails} />}
              </div>
              {d.merchantDetails && (
                <div className="text-[13px] font-mono whitespace-pre-wrap break-words text-foreground/90">{d.merchantDetails}</div>
              )}
              {d.instructions && (
                <div className="pt-3 border-t border-border/50">
                  <div className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground mb-1">Requirements and instructions</div>
                  <div className="text-[13px] whitespace-pre-wrap break-words leading-relaxed text-foreground/90">{d.instructions}</div>
                </div>
              )}
              <div className="flex items-start gap-1.5 text-[11px] text-muted-foreground pt-1">
                <ShieldCheck className="w-3.5 h-3.5 text-success shrink-0" />
                Only pay the merchant shown here. Vorta staff will never ask you to pay anyone else.
              </div>
            </div>
          )}

          {d.status === "INSTRUCTIONS_SENT" && (
            <div className="space-y-3">
              <div className="text-sm font-medium text-foreground">Paid the merchant?</div>
              <div>
                <label className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground mb-1 block">Payment reference</label>
                <Input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={200}
                  placeholder="Receipt number, transaction ID or reference" />
              </div>
              <div>
                <label className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground mb-1 block">Note (optional)</label>
                <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={500}
                  placeholder="Anything that helps us find your payment" />
              </div>
              <Button onClick={markPaid} disabled={paidMut.isPending}>
                {paidMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "I've paid"}
              </Button>
            </div>
          )}

          {d.status === "PAID" && (
            <Notice icon={Clock}>
              We're verifying your payment{d.paymentReference ? <> (reference <span className="font-mono">{d.paymentReference}</span>)</> : null}.
              Your balance is credited in USD as soon as it's confirmed.
            </Notice>
          )}

          {d.status === "APPROVED" && (
            <Notice icon={Check} tone="success">
              Credited to your balance{d.decidedAt ? ` on ${format(new Date(d.decidedAt), "MMM d, yyyy")}` : ""}. You'll find it in{" "}
              <Link href="/transactions" className="underline">Transactions</Link>.
            </Notice>
          )}

          {d.status === "REJECTED" && (
            <Notice icon={X} tone="danger">
              This deposit was not approved{d.rejectionReason ? `: ${d.rejectionReason}` : "."} If you have already paid, contact support with your reference.
            </Notice>
          )}

          {d.status === "CANCELLED" && <Notice icon={X}>You cancelled this request.</Notice>}

          {(d.status === "REQUESTED" || d.status === "INSTRUCTIONS_SENT") && (
            <div className="pt-1">
              <Button variant="ghost" size="sm" onClick={cancel} disabled={cancelMut.isPending} className="text-muted-foreground -ml-2">
                Cancel request
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Notice({ icon: Icon, tone, children }: { icon: React.ElementType; tone?: "success" | "danger"; children: React.ReactNode }) {
  return (
    <div className={cn(
      "flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-[12.5px] leading-relaxed",
      tone === "success" ? "border-success/30 bg-success/5" : tone === "danger" ? "border-danger/30 bg-danger/5" : "border-border/60 bg-secondary/20",
    )}>
      <Icon className={cn("w-4 h-4 shrink-0 mt-0.5", tone === "success" ? "text-success" : tone === "danger" ? "text-danger" : "text-muted-foreground")} />
      <div className="text-foreground/90">{children}</div>
    </div>
  );
}

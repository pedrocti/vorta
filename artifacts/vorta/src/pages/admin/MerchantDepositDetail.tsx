import { useState } from "react";
import { Link, useParams } from "wouter";
import { format } from "date-fns";
import { ArrowLeft, Loader2, Check, X } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  useAdminGetMerchantDeposit,
  useAdminSendMerchantInstructions,
  useAdminPreviewMerchantDeposit,
  useAdminApproveMerchantDeposit,
  useAdminRejectMerchantDeposit,
  getAdminGetMerchantDepositQueryKey,
} from "@workspace/api-client-react";
import type { DepositConversionPreview } from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type Method = "RATE" | "EXACT_USD";
const errorText = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);

export default function AdminMerchantDepositDetail() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { data: d, isLoading } = useAdminGetMerchantDeposit(id!);
  const instructionsMut = useAdminSendMerchantInstructions();
  const previewMut = useAdminPreviewMerchantDeposit();
  const approveMut = useAdminApproveMerchantDeposit();
  const rejectMut = useAdminRejectMerchantDeposit();

  const [merchantName, setMerchantName] = useState<string | null>(null);
  const [merchantDetails, setMerchantDetails] = useState<string | null>(null);
  const [instructions, setInstructions] = useState<string | null>(null);

  const [dialog, setDialog] = useState<"approve" | "reject" | null>(null);
  const [originalAmount, setOriginalAmount] = useState("");
  const [method, setMethod] = useState<Method>("RATE");
  const [usdRate, setUsdRate] = useState("");
  const [usdCredit, setUsdCredit] = useState("");
  const [rateSource, setRateSource] = useState("");
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const [preview, setPreview] = useState<{ key: string; result: DepositConversionPreview } | null>(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: getAdminGetMerchantDepositQueryKey(id!) });

  if (isLoading || !d) {
    return <div className="space-y-4"><Skeleton className="h-8 w-56" /><Skeleton className="h-64 w-full rounded-xl" /></div>;
  }

  // The form starts from what was last sent, so a correction only changes what needs changing.
  const name = merchantName ?? d.merchantName ?? "";
  const details = merchantDetails ?? d.merchantDetails ?? "";
  const steps = instructions ?? d.instructions ?? "";
  const canInstruct = d.status === "REQUESTED" || d.status === "INSTRUCTIONS_SENT";
  const canDecide = d.status === "INSTRUCTIONS_SENT" || d.status === "PAID";
  const canReject = canInstruct || d.status === "PAID";

  const conversion = {
    originalAmount: originalAmount.trim(),
    method,
    rateSource: rateSource.trim(),
    ...(method === "RATE" ? { usdRate: usdRate.trim() } : { usdCredit: usdCredit.trim() }),
  };
  const conversionKey = JSON.stringify(conversion);
  const previewIsCurrent = preview?.key === conversionKey;

  const sendInstructions = () => {
    if (!name.trim() || !details.trim() || !steps.trim()) {
      toast.error("Merchant name, details and instructions are all required");
      return;
    }
    instructionsMut.mutate(
      { id: d.id, data: { merchantName: name.trim(), merchantDetails: details.trim(), instructions: steps.trim() } },
      {
        onSuccess: () => { toast.success("Instructions sent to the user"); setMerchantName(null); setMerchantDetails(null); setInstructions(null); refresh(); },
        onError: (err) => toast.error(errorText(err, "Could not send instructions")),
      },
    );
  };

  const openApprove = () => {
    setOriginalAmount(d.requestedAmount); setMethod("RATE"); setUsdCredit(""); setRateSource(""); setNote(""); setPreview(null);
    setUsdRate(d.currency === "USD" ? "1.0000" : "");
    setDialog("approve");
  };

  const runPreview = () => {
    const key = conversionKey;
    previewMut.mutate({ id: d.id, data: conversion }, {
      onSuccess: (result) => setPreview({ key, result }),
      onError: (err) => { setPreview(null); toast.error(errorText(err, "Preview failed")); },
    });
  };

  const approve = () => {
    if (!previewIsCurrent) return;
    approveMut.mutate({ id: d.id, data: { ...conversion, note: note.trim() || null } }, {
      onSuccess: () => { toast.success(`Approved · $${preview!.result.usdCredit} credited`); setDialog(null); refresh(); },
      onError: (err) => toast.error(errorText(err, "Approve failed")),
    });
  };

  const reject = () => {
    if (!reason.trim()) { toast.error("A reason is required"); return; }
    rejectMut.mutate({ id: d.id, data: { reason: reason.trim() } }, {
      onSuccess: () => { toast.success("Rejected"); setDialog(null); refresh(); },
      onError: (err) => toast.error(errorText(err, "Reject failed")),
    });
  };

  return (
    <div className="space-y-6 page-enter">
      <Button variant="ghost" size="sm" asChild className="-ml-2">
        <Link href="/admin/merchant-deposits"><ArrowLeft className="w-4 h-4 mr-1" />Merchant deposits</Link>
      </Button>
      <PageHeader title={`${d.requestedAmount} ${d.currency}`} description={`${d.userName || d.userEmail} · ${d.userEmail}`} />

      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <Card className="bg-card/50 border-border/50">
            <CardContent className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="text-sm font-semibold">Merchant instructions</div>
                <StatusBadge status={d.status} />
              </div>
              {canInstruct ? (
                <div className="space-y-3">
                  <Field label="Merchant name">
                    <Input value={name} onChange={(e) => setMerchantName(e.target.value)} maxLength={120} placeholder="e.g. Acme Payments Ltd" />
                  </Field>
                  <Field label="Merchant details (what the user pays to)">
                    <Textarea value={details} onChange={(e) => setMerchantDetails(e.target.value)} rows={4} maxLength={2000}
                      placeholder={"Account or wallet details, payment link, phone number…"} className="font-mono text-[13px]" />
                  </Field>
                  <Field label="Requirements and instructions">
                    <Textarea value={steps} onChange={(e) => setInstructions(e.target.value)} rows={5} maxLength={4000}
                      placeholder={"What the user must do, any limits or ID they need, the reference to use, how long it takes…"} />
                  </Field>
                  <Button onClick={sendInstructions} disabled={instructionsMut.isPending}>
                    {instructionsMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : d.status === "REQUESTED" ? "Send to user" : "Update and resend"}
                  </Button>
                </div>
              ) : d.merchantName ? (
                <div className="space-y-2 text-[13px]">
                  <div className="font-medium">{d.merchantName}</div>
                  <div className="font-mono whitespace-pre-wrap text-foreground/90">{d.merchantDetails}</div>
                  <div className="whitespace-pre-wrap text-foreground/90 pt-2 border-t border-border/50">{d.instructions}</div>
                </div>
              ) : (
                <div className="text-sm text-muted-foreground">No instructions were sent.</div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-5">
          <Card className="bg-card/50 border-border/50">
            <CardContent className="p-5 space-y-2.5 text-[13px]">
              <Row label="Requested">{format(new Date(d.createdAt), "MMM d, yyyy HH:mm")}</Row>
              {d.userNote && <Row label="User note">{d.userNote}</Row>}
              {d.instructionsAt && <Row label="Instructions sent">{format(new Date(d.instructionsAt), "MMM d, HH:mm")}</Row>}
              {d.paidAt && <Row label="Marked paid">{format(new Date(d.paidAt), "MMM d, HH:mm")}</Row>}
              {d.paymentReference && <Row label="Reference"><span className="font-mono">{d.paymentReference}</span></Row>}
              {d.paymentNote && <Row label="Payment note">{d.paymentNote}</Row>}
              {d.conversion && (
                <>
                  <Row label="Received">{d.conversion.originalAmount} {d.currency}</Row>
                  {d.conversion.usdRate && <Row label="Rate">${d.conversion.usdRate} per {d.currency}</Row>}
                  <Row label="Rate source">{d.conversion.rateSource}</Row>
                  <Row label="Credited"><span className="font-mono font-semibold">${d.conversion.usdCredit}</span></Row>
                </>
              )}
              {d.rejectionReason && <Row label="Rejected">{d.rejectionReason}</Row>}
            </CardContent>
          </Card>
          {(canDecide || canReject) && (
            <div className="flex gap-2">
              {canDecide && <Button onClick={openApprove}><Check className="w-3.5 h-3.5 mr-1.5" />Approve</Button>}
              {canReject && <Button variant="outline" onClick={() => { setReason(""); setDialog("reject"); }}><X className="w-3.5 h-3.5 mr-1.5" />Reject</Button>}
            </div>
          )}
          {d.status === "INSTRUCTIONS_SENT" && (
            <p className="text-[11.5px] text-muted-foreground">The user hasn't marked this as paid. Approve only after you've confirmed the payment with the merchant.</p>
          )}
        </div>
      </div>

      <Dialog open={dialog === "approve"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Approve merchant deposit</DialogTitle>
            <DialogDescription>Enter what the merchant confirmed you received. The user is credited in USD.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <Field label={`Amount received (${d.currency})`}>
              <Input value={originalAmount} onChange={(e) => setOriginalAmount(e.target.value)} className="font-mono" inputMode="decimal" />
            </Field>
            <Field label="Convert using">
              <div className="grid grid-cols-2 gap-2">
                {(["RATE", "EXACT_USD"] as const).map((m) => (
                  <button key={m} type="button" onClick={() => setMethod(m)}
                    className={cn("rounded-lg border px-3 py-2 text-xs font-medium transition-colors",
                      method === m ? "border-primary/70 bg-primary/10 text-foreground" : "border-border/60 text-muted-foreground hover:text-foreground")}>
                    {m === "RATE" ? "Exchange rate" : "Exact USD amount"}
                  </button>
                ))}
              </div>
            </Field>
            {method === "RATE" ? (
              <Field label={`USD per 1 ${d.currency}`}>
                <Input value={usdRate} onChange={(e) => setUsdRate(e.target.value)} className="font-mono" inputMode="decimal" />
              </Field>
            ) : (
              <Field label="USD to credit">
                <Input value={usdCredit} onChange={(e) => setUsdCredit(e.target.value)} className="font-mono" inputMode="decimal" />
              </Field>
            )}
            <Field label="Rate source (required)">
              <Input value={rateSource} onChange={(e) => setRateSource(e.target.value)} placeholder="e.g. Merchant settlement statement 25 Dec" />
            </Field>
            <Field label="Note for user (optional)">
              <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
            </Field>
            <div className={cn("rounded-lg border p-3 text-sm",
              previewIsCurrent ? "border-success/40 bg-success/5" : "border-border/60 bg-secondary/20 text-muted-foreground")}>
              {previewIsCurrent ? (
                <>
                  <div className="text-[11px] uppercase tracking-[0.1em] text-muted-foreground">User will be credited</div>
                  <div className="font-mono text-xl font-semibold text-foreground mt-0.5">${preview!.result.usdCredit}</div>
                </>
              ) : (
                <span className="text-xs">Preview the USD credit before approving. Any change needs a new preview.</span>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDialog(null)}>Cancel</Button>
            <Button variant="outline" onClick={runPreview} disabled={previewMut.isPending}>
              {previewMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Preview"}
            </Button>
            <Button onClick={approve} disabled={!previewIsCurrent || approveMut.isPending}>
              {approveMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Approve and credit"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "reject"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject merchant deposit</DialogTitle>
            <DialogDescription>The user is emailed this reason. This can't be undone.</DialogDescription>
          </DialogHeader>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={4} maxLength={1000}
            placeholder="e.g. The merchant has no record of this payment." />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDialog(null)}>Cancel</Button>
            <Button onClick={reject} disabled={rejectMut.isPending} className="bg-danger hover:bg-danger/90 text-danger-foreground">
              {rejectMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Send rejection"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">{label}</label>
      {children}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-muted-foreground text-xs shrink-0">{label}</span>
      <span className="text-right text-foreground break-words min-w-0">{children}</span>
    </div>
  );
}

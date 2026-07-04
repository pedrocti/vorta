import { useState } from "react";
import { useLocation, useRoute } from "wouter";
import { format } from "date-fns";
import {
  ArrowLeft, Loader2, DollarSign, Check, X, Sparkles,
  Bitcoin, Landmark, Banknote, Globe, Smartphone,
  User, ShieldCheck, ShieldAlert, Clock, Info, ExternalLink,
  Play, AlertTriangle, Copy, Send,
} from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  useAdminGetTransfer,
  useAdminStartTransferReview,
  useAdminQuoteTransfer,
  useAdminStartTransferProcessing,
  useAdminCompleteTransfer,
  useAdminRejectTransfer,
  getAdminGetTransferQueryKey,
  getAdminListTransfersQueryKey,
} from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const DEST_META = {
  CRYPTO_WALLET:      { icon: Bitcoin,    label: "Crypto wallet" },
  BANK_WIRE:          { icon: Landmark,   label: "Bank wire" },
  ACH:                { icon: Banknote,   label: "ACH transfer" },
  SEPA_INTERNATIONAL: { icon: Globe,      label: "SEPA / International" },
  ONLINE_PAYMENT:     { icon: Smartphone, label: "Online payment" },
} as const;

const STATUS_META: Record<string, { label: string; color: string }> = {
  NEW:          { label: "New",         color: "bg-primary/10 text-primary border-primary/30" },
  REVIEWING:    { label: "Reviewing",   color: "bg-primary/10 text-primary border-primary/30" },
  QUOTED:       { label: "Quote sent",  color: "bg-warning/10 text-warning border-warning/30" },
  PAID_HOLDING: { label: "Paid",        color: "bg-warning/10 text-warning border-warning/30" },
  PROCESSING:   { label: "Processing",  color: "bg-primary/10 text-primary border-primary/30" },
  COMPLETED:    { label: "Completed",   color: "bg-success/10 text-success border-success/30" },
  REJECTED:     { label: "Rejected",    color: "bg-danger/10 text-danger border-danger/30" },
  CANCELLED:    { label: "Cancelled",   color: "bg-secondary/40 text-muted-foreground border-border/50" },
};

export default function AdminTransferDetail() {
  const [, params] = useRoute<{ id: string }>("/admin/transfers/:id");
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const id = params?.id ?? "";

  const { data: request, isLoading } = useAdminGetTransfer(id, {
    query: {
      enabled: !!id,
      queryKey: getAdminGetTransferQueryKey(id),
      refetchInterval: 15000,
    },
  });

  const startReviewMut = useAdminStartTransferReview();
  const quoteMut = useAdminQuoteTransfer();
  const startProcessingMut = useAdminStartTransferProcessing();
  const completeMut = useAdminCompleteTransfer();
  const rejectMut = useAdminRejectTransfer();

  const [showQuote, setShowQuote] = useState(false);
  const [quoteFee, setQuoteFee] = useState("");
  const [quoteNotes, setQuoteNotes] = useState("");
  const [showComplete, setShowComplete] = useState(false);
  const [completeRef, setCompleteRef] = useState("");
  const [completeNotes, setCompleteNotes] = useState("");
  const [showReject, setShowReject] = useState(false);
  const [rejectReason, setRejectReason] = useState("");

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: getAdminGetTransferQueryKey(id) });
    queryClient.invalidateQueries({ queryKey: getAdminListTransfersQueryKey() });
  };

  const handleStartReview = () => {
    startReviewMut.mutate({ id }, {
      onSuccess: () => { toast.success("Started review"); refresh(); },
      onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Failed"),
    });
  };

  const handleQuote = () => {
    if (!quoteFee || parseFloat(quoteFee) < 0) { toast.error("Enter a non-negative fee"); return; }
    quoteMut.mutate({ id, data: { fee: quoteFee.trim(), notes: quoteNotes.trim() || null } }, {
      onSuccess: () => {
        toast.success("Quote sent");
        setShowQuote(false); setQuoteFee(""); setQuoteNotes("");
        refresh();
      },
      onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Failed"),
    });
  };

  const handleStartProcessing = () => {
    startProcessingMut.mutate({ id }, {
      onSuccess: () => { toast.success("Now processing"); refresh(); },
      onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Failed"),
    });
  };

  const handleComplete = () => {
    if (!completeRef.trim()) { toast.error("Fulfillment reference is required"); return; }
    completeMut.mutate({ id, data: { reference: completeRef.trim(), notes: completeNotes.trim() || null } }, {
      onSuccess: () => {
        toast.success("Transfer completed");
        setShowComplete(false); setCompleteRef(""); setCompleteNotes("");
        refresh();
      },
      onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Failed"),
    });
  };

  const handleReject = () => {
    if (!rejectReason.trim()) { toast.error("Rejection reason is required"); return; }
    rejectMut.mutate({ id, data: { reason: rejectReason.trim() } }, {
      onSuccess: () => {
        toast.success("Transfer rejected and refunded");
        setShowReject(false); setRejectReason("");
        refresh();
      },
      onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Failed"),
    });
  };

  if (isLoading || !request) {
    return (
      <div className="space-y-6 page-enter">
        <Button variant="ghost" size="sm" onClick={() => setLocation("/admin/transfers")}>
          <ArrowLeft className="w-4 h-4 mr-1" /> Queue
        </Button>
        <Skeleton className="h-40 rounded-2xl" />
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    );
  }

  const destMeta = DEST_META[request.destinationType as keyof typeof DEST_META];
  const DestIcon = destMeta?.icon ?? Send;
  const statusMeta = STATUS_META[request.status];
  const isVerified = request.userKycStatus === "APPROVED";

  const canStartReview = request.status === "NEW";
  const canQuote = ["NEW", "REVIEWING", "QUOTED"].includes(request.status);
  const canStartProcessing = request.status === "PAID_HOLDING";
  const canComplete = ["PROCESSING", "PAID_HOLDING"].includes(request.status);
  const canReject = !["COMPLETED", "REJECTED", "CANCELLED"].includes(request.status);

  return (
    <div className="space-y-6 page-enter">
      <Button variant="ghost" size="sm" onClick={() => setLocation("/admin/transfers")}>
        <ArrowLeft className="w-4 h-4 mr-1" /> Queue
      </Button>

      <PageHeader
        title={`${request.sourceAmount} ${request.sourceCurrency} → ${destMeta?.label}`}
        description={`Requested by ${request.userEmail}`}
        actions={
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className={cn(
              "inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.1em] px-2 py-0.5 rounded-full border font-medium",
              isVerified ? "bg-success/10 border-success/30 text-success" : "bg-warning/10 border-warning/30 text-warning",
            )}>
              {isVerified ? <ShieldCheck className="w-3 h-3" /> : <ShieldAlert className="w-3 h-3" />}
              {isVerified ? "KYC verified" : "Unverified"}
            </span>
            <span className={cn("inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.1em] px-2 py-0.5 rounded-full border font-medium", statusMeta?.color)}>
              {statusMeta?.label ?? request.status}
            </span>
          </div>
        }
      />

      {/* KYC warning banner */}
      {!isVerified && (
        <div className="rounded-xl border border-warning/40 bg-warning/5 p-3 flex items-start gap-2.5 text-xs">
          <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" />
          <div>
            <div className="font-medium text-foreground mb-0.5">User is not KYC verified</div>
            <div className="text-muted-foreground leading-relaxed">
              Confirm your compliance policy allows processing this transfer. Consider rejecting and requesting KYC completion first.
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[1fr,380px] gap-6">
        {/* Left: destination details + amount breakdown */}
        <div className="space-y-6">
          {/* Amount card */}
          <Card className="bg-card/50 backdrop-blur-sm border-border/50">
            <CardContent className="p-5">
              <div className="flex items-center gap-2 mb-4">
                <DollarSign className="w-4 h-4 text-primary" />
                <h3 className="text-sm font-semibold tracking-tight">Amount</h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <StatTile label="User requested" value={`${request.sourceAmount}`} currency={request.sourceCurrency} highlighted />
                <StatTile label="Quote fee" value={request.quotedFee ?? "—"} currency={request.quotedFee ? request.sourceCurrency : undefined} />
                <StatTile label="Total (charged)" value={request.quotedTotal ?? "—"} currency={request.quotedTotal ? request.sourceCurrency : undefined} highlighted={!!request.quotedTotal} />
              </div>
              {request.heldAmount && (
                <div className="mt-4 rounded-lg border border-success/30 bg-success/5 p-3 flex items-start gap-2.5 text-xs">
                  <Check className="w-4 h-4 text-success shrink-0 mt-0.5" />
                  <div>
                    <div className="font-medium text-foreground">Funds held from user wallet</div>
                    <div className="text-muted-foreground mt-0.5">
                      {request.heldAmount} {request.sourceCurrency} on {request.heldAt ? format(new Date(request.heldAt), "MMM d, yyyy 'at' HH:mm") : "unknown"}
                    </div>
                  </div>
                </div>
              )}
              {request.quoteNotes && (
                <div className="mt-3 text-xs text-muted-foreground italic leading-relaxed">
                  Quote note to user: "{request.quoteNotes}"
                </div>
              )}
            </CardContent>
          </Card>

          {/* Destination card */}
          <Card className="bg-card/50 backdrop-blur-sm border-border/50">
            <CardContent className="p-5">
              <div className="flex items-center gap-2 mb-4">
                <DestIcon className="w-4 h-4 text-primary" />
                <h3 className="text-sm font-semibold tracking-tight">Destination — {destMeta?.label}</h3>
              </div>
              <DestinationDetails type={request.destinationType} details={request.destinationDetails} />
              {request.userMemo && (
                <div className="mt-4 pt-4 border-t border-border/40">
                  <div className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground mb-1">User memo</div>
                  <div className="text-xs text-foreground italic">"{request.userMemo}"</div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Fulfillment card (visible after COMPLETED) */}
          {request.status === "COMPLETED" && request.fulfillmentReference && (
            <Card className="bg-success/5 backdrop-blur-sm border-success/30">
              <CardContent className="p-5">
                <div className="flex items-center gap-2 mb-3">
                  <Check className="w-4 h-4 text-success" />
                  <h3 className="text-sm font-semibold tracking-tight">Fulfillment</h3>
                </div>
                <div className="space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-muted-foreground">Reference</span>
                    <div className="flex items-center gap-2">
                      <code className="font-mono text-foreground break-all">{request.fulfillmentReference}</code>
                      <button
                        onClick={() => { navigator.clipboard.writeText(request.fulfillmentReference ?? ""); toast.success("Copied"); }}
                        className="text-muted-foreground hover:text-primary transition-colors"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  {request.completedAt && (
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-muted-foreground">Completed</span>
                      <span className="text-foreground">{format(new Date(request.completedAt), "MMM d, yyyy 'at' HH:mm")}</span>
                    </div>
                  )}
                  {request.fulfillmentNotes && (
                    <div className="pt-2 border-t border-border/40 text-muted-foreground italic">
                      "{request.fulfillmentNotes}"
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Rejection card */}
          {request.status === "REJECTED" && (
            <Card className="bg-danger/5 backdrop-blur-sm border-danger/30">
              <CardContent className="p-5">
                <div className="flex items-center gap-2 mb-3">
                  <X className="w-4 h-4 text-danger" />
                  <h3 className="text-sm font-semibold tracking-tight">Rejected</h3>
                </div>
                <div className="space-y-2 text-xs">
                  {request.rejectionReason && (
                    <div className="text-foreground italic">"{request.rejectionReason}"</div>
                  )}
                  {request.rejectedAt && (
                    <div className="text-muted-foreground mt-2">
                      {format(new Date(request.rejectedAt), "MMM d, yyyy 'at' HH:mm")}
                    </div>
                  )}
                  {request.heldAmount && (
                    <div className="mt-3 pt-3 border-t border-border/40 flex items-center gap-2 text-success">
                      <Check className="w-3.5 h-3.5" />
                      Refunded {request.heldAmount} {request.sourceCurrency} to user
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Right: Actions + timeline */}
        <div className="space-y-4">
          {/* Actions */}
          <Card className="bg-card/50 backdrop-blur-sm border-border/50">
            <CardContent className="p-4 space-y-2">
              <div className="text-xs uppercase tracking-[0.1em] text-muted-foreground font-semibold mb-2">Actions</div>
              {canStartReview && (
                <Button className="w-full justify-start" size="sm" variant="outline" onClick={handleStartReview} disabled={startReviewMut.isPending}>
                  {startReviewMut.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" /> : <Clock className="w-3.5 h-3.5 mr-1.5" />}
                  Start review
                </Button>
              )}
              {canQuote && (
                <Button className="w-full justify-start" size="sm" onClick={() => {
                  setQuoteFee(request.quotedFee ?? "");
                  setQuoteNotes(request.quoteNotes ?? "");
                  setShowQuote(true);
                }}>
                  <DollarSign className="w-3.5 h-3.5 mr-1.5" />
                  {request.status === "QUOTED" ? "Revise quote" : "Send quote"}
                </Button>
              )}
              {canStartProcessing && (
                <Button className="w-full justify-start" size="sm" onClick={handleStartProcessing} disabled={startProcessingMut.isPending}>
                  {startProcessingMut.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" /> : <Play className="w-3.5 h-3.5 mr-1.5" />}
                  Start processing
                </Button>
              )}
              {canComplete && (
                <Button className="w-full justify-start" size="sm" onClick={() => setShowComplete(true)}>
                  <Check className="w-3.5 h-3.5 mr-1.5" />
                  Mark completed
                </Button>
              )}
              {canReject && (
                <Button className="w-full justify-start text-danger border-danger/50 hover:bg-danger/10 hover:text-danger" size="sm" variant="outline" onClick={() => setShowReject(true)}>
                  <X className="w-3.5 h-3.5 mr-1.5" />
                  Reject {request.heldAmount ? "+ refund" : ""}
                </Button>
              )}
              {!canStartReview && !canQuote && !canStartProcessing && !canComplete && !canReject && (
                <div className="text-[11px] text-muted-foreground italic py-2">No actions available.</div>
              )}
            </CardContent>
          </Card>

          {/* Timeline */}
          <Card className="bg-card/50 backdrop-blur-sm border-border/50">
            <CardContent className="p-4">
              <div className="text-xs uppercase tracking-[0.1em] text-muted-foreground font-semibold mb-3">Timeline</div>
              <div className="space-y-2 text-xs">
                <TimeRow label="Submitted" iso={request.createdAt} />
                {request.quotedAt && <TimeRow label="Quoted" iso={request.quotedAt} />}
                {request.heldAt && <TimeRow label="Funds held" iso={request.heldAt} />}
                {request.processingStartedAt && <TimeRow label="Processing" iso={request.processingStartedAt} />}
                {request.completedAt && <TimeRow label="Completed" iso={request.completedAt} />}
                {request.rejectedAt && <TimeRow label="Rejected" iso={request.rejectedAt} />}
                {request.cancelledAt && <TimeRow label="Cancelled" iso={request.cancelledAt} />}
              </div>
            </CardContent>
          </Card>

          {/* User info */}
          <Card className="bg-card/50 backdrop-blur-sm border-border/50">
            <CardContent className="p-4">
              <div className="text-xs uppercase tracking-[0.1em] text-muted-foreground font-semibold mb-3">User</div>
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-primary/10 border border-primary/30 flex items-center justify-center text-xs font-semibold text-primary shrink-0">
                  {(request.userName || request.userEmail).charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium truncate">{request.userName || "—"}</div>
                  <div className="text-[11px] text-muted-foreground truncate">{request.userEmail}</div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Quote dialog */}
      <Dialog open={showQuote} onOpenChange={setShowQuote}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Send quote</DialogTitle>
            <DialogDescription>
              User will be prompted to accept. Accepting debits <strong>source amount + fee</strong> from their {request.sourceCurrency} wallet.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2 space-y-4">
            <div className="rounded-lg bg-secondary/20 border border-border/40 p-3 text-xs">
              <div className="flex justify-between mb-1">
                <span className="text-muted-foreground">Source amount</span>
                <span className="font-mono">{request.sourceAmount} {request.sourceCurrency}</span>
              </div>
              <div className="flex justify-between mb-1">
                <span className="text-muted-foreground">Your fee</span>
                <span className="font-mono">{quoteFee || "0.00"} {request.sourceCurrency}</span>
              </div>
              <div className="border-t border-border/40 mt-2 pt-2 flex justify-between font-semibold">
                <span>User pays</span>
                <span className="font-mono">
                  {(parseFloat(request.sourceAmount) + parseFloat(quoteFee || "0")).toFixed(8).replace(/\.?0+$/, "")} {request.sourceCurrency}
                </span>
              </div>
            </div>
            <div>
              <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">Fee ({request.sourceCurrency})</label>
              <Input value={quoteFee} onChange={(e) => setQuoteFee(e.target.value)} placeholder="0.00" className="font-mono" inputMode="decimal" autoFocus />
            </div>
            <div>
              <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">Notes for user (optional)</label>
              <Textarea value={quoteNotes} onChange={(e) => setQuoteNotes(e.target.value)} placeholder="Fee breakdown: network gas + wire fee." rows={3} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowQuote(false)}>Cancel</Button>
            <Button onClick={handleQuote} disabled={quoteMut.isPending || quoteFee === ""}>
              {quoteMut.isPending && <Loader2 className="w-4 h-4 animate-spin mr-1.5" />}
              Send quote
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Complete dialog */}
      <Dialog open={showComplete} onOpenChange={setShowComplete}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mark completed</DialogTitle>
            <DialogDescription>
              This is the record of proof that the transfer was actually sent. Held funds settle to Vorta reserve.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2 space-y-4">
            <div>
              <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">
                Fulfillment reference <span className="text-danger">*</span>
              </label>
              <Input value={completeRef} onChange={(e) => setCompleteRef(e.target.value)} placeholder="0xabc... / Wire ref / Confirmation #" className="font-mono" autoFocus />
              <div className="text-[11px] text-muted-foreground mt-1">Tx hash, wire confirmation number, ACH trace, or provider ref.</div>
            </div>
            <div>
              <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">Notes (optional)</label>
              <Textarea value={completeNotes} onChange={(e) => setCompleteNotes(e.target.value)} rows={3} placeholder="Sent via Coinbase custody. On-chain confirmation in 15 minutes." />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowComplete(false)}>Cancel</Button>
            <Button onClick={handleComplete} disabled={completeMut.isPending || !completeRef.trim()}>
              {completeMut.isPending && <Loader2 className="w-4 h-4 animate-spin mr-1.5" />}
              Confirm completed
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reject dialog */}
      <Dialog open={showReject} onOpenChange={setShowReject}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject transfer{request.heldAmount ? " and refund" : ""}</DialogTitle>
            <DialogDescription>
              {request.heldAmount
                ? `${request.heldAmount} ${request.sourceCurrency} will be refunded to the user's wallet. This action is audit-logged.`
                : "This action is audit-logged."}
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">Reason (required)</label>
            <Textarea value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} rows={4} placeholder="Explain why — this is visible to the user." autoFocus />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowReject(false)}>Cancel</Button>
            <Button onClick={handleReject} disabled={rejectMut.isPending || !rejectReason.trim()} className="bg-danger hover:bg-danger/90 text-danger-foreground">
              {rejectMut.isPending && <Loader2 className="w-4 h-4 animate-spin mr-1.5" />}
              Confirm reject
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function StatTile({ label, value, currency, highlighted }: { label: string; value: string; currency?: string; highlighted?: boolean }) {
  return (
    <div className={cn(
      "rounded-lg border p-3",
      highlighted ? "border-primary/40 bg-primary/5" : "border-border/40 bg-secondary/10",
    )}>
      <div className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground mb-1">{label}</div>
      <div className={cn("text-lg font-semibold tabular-nums leading-tight break-all", highlighted && "text-primary")}>
        {value}
        {currency && <span className="text-[11px] text-muted-foreground ml-1 font-normal">{currency}</span>}
      </div>
    </div>
  );
}

function TimeRow({ label, iso }: { label: string; iso: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-foreground text-right">{format(new Date(iso), "MMM d, HH:mm")}</span>
    </div>
  );
}

function DestinationDetails({ type, details }: { type: string; details: unknown }) {
  if (!details || typeof details !== "object") {
    return <div className="text-xs text-muted-foreground italic">No details</div>;
  }
  const d = details as Record<string, unknown>;

  const rows: { label: string; value: string; mono?: boolean; copy?: boolean }[] = [];
  const push = (label: string, value: unknown, opts?: { mono?: boolean; copy?: boolean }) => {
    if (value === null || value === undefined || value === "") return;
    rows.push({ label, value: String(value), mono: opts?.mono, copy: opts?.copy });
  };

  switch (type) {
    case "CRYPTO_WALLET":
      push("Network", d.network);
      push("Address", d.address, { mono: true, copy: true });
      push("Tag / memo", d.tag, { mono: true });
      break;
    case "BANK_WIRE":
      push("Holder", d.holderName);
      push("Bank", d.bankName);
      push("Account #", d.accountNumber, { mono: true, copy: true });
      push("SWIFT / BIC", d.swiftBic, { mono: true, copy: true });
      push("Bank country", d.bankCountry);
      push("Holder address", d.holderAddress);
      break;
    case "ACH":
      push("Holder", d.holderName);
      push("Routing #", d.routingNumber, { mono: true, copy: true });
      push("Account #", d.accountNumber, { mono: true, copy: true });
      push("Account type", d.accountType);
      break;
    case "SEPA_INTERNATIONAL":
      push("Holder", d.holderName);
      push("IBAN", d.iban, { mono: true, copy: true });
      push("BIC", d.bic, { mono: true, copy: true });
      push("Country", d.holderCountry);
      push("Holder address", d.holderAddress);
      break;
    case "ONLINE_PAYMENT":
      push("Provider", d.provider);
      push("Identifier", d.identifier, { mono: true, copy: true });
      push("Notes", d.notes);
      break;
  }

  if (rows.length === 0) {
    return <div className="text-xs text-muted-foreground italic">No structured details</div>;
  }

  return (
    <div className="space-y-2.5">
      {rows.map((r) => (
        <div key={r.label}>
          <div className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground mb-0.5">{r.label}</div>
          <div className="flex items-center gap-2">
            <div className={cn(
              "text-xs flex-1 min-w-0 break-all",
              r.mono ? "font-mono text-foreground" : "text-foreground",
            )}>
              {r.value}
            </div>
            {r.copy && (
              <button
                onClick={() => { navigator.clipboard.writeText(r.value); toast.success("Copied"); }}
                className="text-muted-foreground hover:text-primary transition-colors shrink-0"
                title="Copy"
              >
                <Copy className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

import { useParams, useLocation, Link } from "wouter";
import { motion } from "framer-motion";
import {
  ArrowLeft, ArrowRight, CheckCircle2, XCircle, Clock, Loader2, AlertTriangle,
  Ban, ArrowUpRight,
} from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetTransfer,
  useAcceptTransferQuote,
  useCancelMyTransfer,
  getGetTransferQueryKey,
  getListMyTransfersQueryKey,
} from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

type Status = "NEW" | "REVIEWING" | "QUOTED" | "PAID_HOLDING" | "PROCESSING" | "COMPLETED" | "REJECTED" | "CANCELLED";

const STATUS_META: Record<Status, { label: string; tone: string; icon: React.ComponentType<{ className?: string; strokeWidth?: number }> }> = {
  NEW:          { label: "Pending review", tone: "text-muted-foreground bg-muted/50 border-border/60", icon: Clock },
  REVIEWING:    { label: "Under review",   tone: "text-muted-foreground bg-muted/50 border-border/60", icon: Clock },
  QUOTED:       { label: "Quote received", tone: "text-primary bg-primary/10 border-primary/30", icon: AlertTriangle },
  PAID_HOLDING: { label: "Funds held",     tone: "text-primary bg-primary/10 border-primary/30", icon: Loader2 },
  PROCESSING:   { label: "Processing",     tone: "text-primary bg-primary/10 border-primary/30", icon: Loader2 },
  COMPLETED:    { label: "Completed",      tone: "text-success bg-success/10 border-success/30", icon: CheckCircle2 },
  REJECTED:     { label: "Rejected",       tone: "text-danger bg-danger/10 border-danger/30", icon: XCircle },
  CANCELLED:    { label: "Cancelled",      tone: "text-muted-foreground bg-muted/40 border-border/50", icon: Ban },
};

export default function TransferDetail() {
  const params = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const qc = useQueryClient();
  const { data: transfer, isLoading, error } = useGetTransfer(params.id);
  const acceptMut = useAcceptTransferQuote();
  const cancelMut = useCancelMyTransfer();

  const refresh = () => {
    qc.invalidateQueries({ queryKey: getGetTransferQueryKey(params.id) });
    qc.invalidateQueries({ queryKey: getListMyTransfersQueryKey() });
  };

  const onAccept = () => {
    acceptMut.mutate({ id: params.id }, {
      onSuccess: () => { toast.success("Quote accepted. Funds held."); refresh(); },
      onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Could not accept"),
    });
  };

  const onCancel = () => {
    if (!confirm("Cancel this transfer? This action can't be undone.")) return;
    cancelMut.mutate({ id: params.id }, {
      onSuccess: () => { toast.success("Transfer cancelled."); refresh(); },
      onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Could not cancel"),
    });
  };

  if (isLoading) return <TransferDetailSkeleton />;
  if (error || !transfer) return <NotFound />;

  const status = transfer.status as Status;
  const meta = STATUS_META[status];
  const StatusIcon = meta.icon;

  const showAcceptQuote = status === "QUOTED";
  const canCancel = status === "NEW" || status === "REVIEWING" || status === "QUOTED";

  const amount = parseFloat(transfer.sourceAmount);
  const fee = transfer.quotedFee ? parseFloat(transfer.quotedFee) : null;
  const total = transfer.quotedTotal ? parseFloat(transfer.quotedTotal) : null;

  const dest = (transfer.destinationDetails as Record<string, string>) || {};

  return (
    <div className="space-y-6 max-w-2xl">
      <button
        onClick={() => setLocation("/transfers")}
        className="inline-flex items-center gap-1.5 text-[12.5px] text-muted-foreground hover:text-foreground transition-colors -ml-2 px-2 py-1 rounded-md hover:bg-muted/40"
      >
        <ArrowLeft className="w-3.5 h-3.5" strokeWidth={2} />
        Back to transfers
      </button>

      <div>
        <PageHeader title="Transfer" description="Details and status of this transfer." />
        <div className="flex items-center gap-2 mt-3">
          <span className={cn("inline-flex items-center gap-1.5 text-[10.5px] uppercase tracking-[0.15em] font-medium rounded-full border px-2.5 py-1", meta.tone)}>
            <StatusIcon className={cn("w-3 h-3", (status === "PROCESSING" || status === "PAID_HOLDING") && "animate-spin")} strokeWidth={2} />
            {meta.label}
          </span>
          <span className="text-[11px] text-muted-foreground font-mono">
            {transfer.id.slice(0, 12)}...
          </span>
        </div>
      </div>

      {/* Amount block */}
      <Card>
        <CardContent className="p-6 sm:p-7 text-center">
          <div className="text-[10.5px] uppercase tracking-[0.2em] text-muted-foreground font-medium mb-3">
            {showAcceptQuote ? "You'll be charged" : "You send"}
          </div>
          {total !== null && showAcceptQuote ? (
            <>
              <div className="font-mono text-[40px] sm:text-[48px] font-semibold text-foreground leading-none tracking-tight">
                {total.toFixed(2)} <span className="text-[24px] text-muted-foreground">{transfer.sourceCurrency}</span>
              </div>
              <div className="text-[12px] text-muted-foreground mt-3">
                {amount.toFixed(2)} {transfer.sourceCurrency} + {fee?.toFixed(2)} {transfer.sourceCurrency} fee
              </div>
            </>
          ) : (
            <div className="font-mono text-[40px] sm:text-[48px] font-semibold text-foreground leading-none tracking-tight">
              {amount.toFixed(2)} <span className="text-[24px] text-muted-foreground">{transfer.sourceCurrency}</span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Quote acceptance panel — the moment */}
      {showAcceptQuote && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        >
          <Card className="border-primary/40 bg-primary/5">
            <CardContent className="p-5 sm:p-6 space-y-4">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-8 h-8 rounded-lg bg-primary/15 border border-primary/30 flex items-center justify-center">
                    <AlertTriangle className="w-4 h-4 text-primary" strokeWidth={1.75} />
                  </div>
                  <h3 className="text-[15px] font-semibold text-foreground">Quote from our team</h3>
                </div>
                {transfer.quoteNotes && (
                  <p className="text-[13px] text-foreground/85 leading-relaxed pl-10">
                    "{transfer.quoteNotes}"
                  </p>
                )}
              </div>

              <div className="pt-4 border-t border-primary/20 space-y-2 text-[12.5px]">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">You requested</span>
                  <span className="text-foreground font-mono font-medium">{amount.toFixed(2)} {transfer.sourceCurrency}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Fee</span>
                  <span className="text-foreground font-mono font-medium">{fee?.toFixed(2)} {transfer.sourceCurrency}</span>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-primary/20">
                  <span className="text-foreground font-semibold">Total to charge</span>
                  <span className="text-foreground font-mono font-semibold">{total?.toFixed(2)} {transfer.sourceCurrency}</span>
                </div>
              </div>

              <div className="pt-2 grid grid-cols-2 gap-2">
                <Button
                  variant="outline"
                  onClick={onCancel}
                  disabled={acceptMut.isPending || cancelMut.isPending}
                  className="h-11"
                >
                  {cancelMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Reject"}
                </Button>
                <Button
                  onClick={onAccept}
                  disabled={acceptMut.isPending || cancelMut.isPending}
                  className="h-11"
                >
                  {acceptMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : (
                    <>Accept & confirm <ArrowRight className="w-4 h-4 ml-1.5" strokeWidth={2} /></>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Destination */}
      <Card>
        <CardContent className="p-5 sm:p-6">
          <div className="text-[10.5px] uppercase tracking-[0.15em] text-muted-foreground font-medium mb-3">Destination</div>
          <div className="flex items-center gap-2 mb-3">
            <div className="w-8 h-8 rounded-lg bg-muted/50 flex items-center justify-center">
              <ArrowUpRight className="w-4 h-4 text-foreground" strokeWidth={1.75} />
            </div>
            <div className="text-[13.5px] font-medium text-foreground">
              {transfer.destinationType.replace(/_/g, " ")}
            </div>
          </div>
          <div className="space-y-1.5 pl-10">
            {Object.entries(dest).filter(([, v]) => v).map(([k, v]) => (
              <div key={k} className="flex items-start justify-between gap-3 text-[12px]">
                <span className="text-muted-foreground capitalize">{k.replace(/([A-Z])/g, " $1").trim()}</span>
                <span className="text-foreground font-medium text-right break-all max-w-[60%]">{v}</span>
              </div>
            ))}
          </div>
          {transfer.userMemo && (
            <div className="pt-4 mt-4 border-t border-border/40">
              <div className="text-[10.5px] uppercase tracking-[0.15em] text-muted-foreground font-medium mb-2">Your note</div>
              <p className="text-[12.5px] text-foreground/85 leading-relaxed">{transfer.userMemo}</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Timeline */}
      <Card>
        <CardContent className="p-5 sm:p-6">
          <div className="text-[10.5px] uppercase tracking-[0.15em] text-muted-foreground font-medium mb-4">Timeline</div>
          <div className="space-y-3.5">
            <TimelineRow label="Submitted" date={transfer.createdAt} done />
            {transfer.quotedAt && <TimelineRow label="Quoted by team" date={transfer.quotedAt} done />}
            {transfer.heldAt && <TimelineRow label="Funds held" date={transfer.heldAt} done />}
            {transfer.processingStartedAt && <TimelineRow label="Processing started" date={transfer.processingStartedAt} done />}
            {transfer.completedAt && <TimelineRow label="Completed" date={transfer.completedAt} done />}
            {transfer.rejectedAt && <TimelineRow label="Rejected" date={transfer.rejectedAt} done tone="danger" />}
            {transfer.cancelledAt && <TimelineRow label="Cancelled" date={transfer.cancelledAt} done tone="muted" />}
          </div>
          {transfer.rejectionReason && (
            <div className="mt-4 pt-4 border-t border-border/40">
              <div className="text-[10.5px] uppercase tracking-[0.15em] text-danger font-medium mb-2">Rejection reason</div>
              <p className="text-[12.5px] text-foreground/85 leading-relaxed">{transfer.rejectionReason}</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Cancel affordance for NEW/REVIEWING */}
      {canCancel && !showAcceptQuote && (
        <div className="pt-2">
          <Button
            variant="outline"
            onClick={onCancel}
            disabled={cancelMut.isPending}
            className="w-full sm:w-auto text-danger border-danger/40 hover:bg-danger/5 hover:border-danger/60"
          >
            {cancelMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Cancel transfer"}
          </Button>
        </div>
      )}

      {/* Completed CTA */}
      {status === "COMPLETED" && (
        <div className="pt-2">
          <Link href="/transfers/new">
            <Button className="w-full sm:w-auto">
              Make another transfer <ArrowRight className="w-4 h-4 ml-1.5" strokeWidth={2} />
            </Button>
          </Link>
        </div>
      )}
    </div>
  );
}

function TimelineRow({ label, date, done, tone = "primary" }: {
  label: string; date: string; done: boolean; tone?: "primary" | "danger" | "muted";
}) {
  const color = tone === "danger" ? "text-danger" : tone === "muted" ? "text-muted-foreground" : "text-primary";
  return (
    <div className="flex items-start gap-3">
      <div className={cn("w-2 h-2 rounded-full mt-1.5 shrink-0", done ? "bg-primary" : "bg-muted-foreground/40", tone === "danger" && done && "bg-danger", tone === "muted" && done && "bg-muted-foreground/60")} />
      <div className="min-w-0 flex-1">
        <div className={cn("text-[13px] font-medium", done ? color : "text-muted-foreground")}>{label}</div>
        <div className="text-[10.5px] text-muted-foreground mt-0.5">
          {new Date(date).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
        </div>
      </div>
    </div>
  );
}

function NotFound() {
  const [, setLocation] = useLocation();
  return (
    <div className="max-w-md mx-auto text-center py-16">
      <div className="w-14 h-14 rounded-full bg-muted/50 flex items-center justify-center mx-auto mb-5 border border-border/40">
        <XCircle className="w-6 h-6 text-muted-foreground" strokeWidth={1.5} />
      </div>
      <h2 className="text-[18px] font-semibold text-foreground mb-2">Transfer not found</h2>
      <p className="text-[13px] text-muted-foreground mb-6">This transfer doesn't exist or isn't yours.</p>
      <Button onClick={() => setLocation("/transfers")}>Back to transfers</Button>
    </div>
  );
}

function TransferDetailSkeleton() {
  return (
    <div className="space-y-6 max-w-2xl">
      <Skeleton className="h-4 w-32" />
      <div className="space-y-2">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-4 w-56" />
      </div>
      <Skeleton className="h-40 rounded-xl" />
      <Skeleton className="h-56 rounded-xl" />
      <Skeleton className="h-40 rounded-xl" />
    </div>
  );
}

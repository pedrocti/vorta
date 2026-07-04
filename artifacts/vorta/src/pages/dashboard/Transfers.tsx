import { useLocation } from "wouter";
import { format } from "date-fns";
import {
  Send, ArrowRight, Clock, DollarSign, Check, X, Inbox,
  Bitcoin, Landmark, Banknote, Globe, Smartphone, CircleDot,
  Loader2 as SpinIcon, Sparkles,
} from "lucide-react";
import { useListMyTransfers, getListMyTransfersQueryKey } from "@workspace/api-client-react";
import type { TransferRequest } from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const DEST_META = {
  CRYPTO_WALLET:      { icon: Bitcoin,    label: "Crypto",    color: "text-amber-400" },
  BANK_WIRE:          { icon: Landmark,   label: "Wire",      color: "text-sky-400" },
  ACH:                { icon: Banknote,   label: "ACH",       color: "text-emerald-400" },
  SEPA_INTERNATIONAL: { icon: Globe,      label: "SEPA/Intl", color: "text-purple-400" },
  ONLINE_PAYMENT:     { icon: Smartphone, label: "Online",    color: "text-pink-400" },
} as const;

const STATUS_META: Record<string, { label: string; color: string; icon: React.ComponentType<{ className?: string }> }> = {
  NEW:          { label: "Submitted",       color: "bg-secondary/40 text-muted-foreground border-border/50", icon: CircleDot },
  REVIEWING:    { label: "Under review",    color: "bg-primary/10 text-primary border-primary/30",            icon: Clock },
  QUOTED:       { label: "Quote ready",     color: "bg-warning/10 text-warning border-warning/30",            icon: DollarSign },
  PAID_HOLDING: { label: "Funds held",      color: "bg-warning/10 text-warning border-warning/30",            icon: DollarSign },
  PROCESSING:   { label: "Processing",      color: "bg-primary/10 text-primary border-primary/30",            icon: Sparkles },
  COMPLETED:    { label: "Sent",            color: "bg-success/10 text-success border-success/30",            icon: Check },
  REJECTED:     { label: "Rejected",        color: "bg-danger/10 text-danger border-danger/30",               icon: X },
  CANCELLED:    { label: "Cancelled",       color: "bg-secondary/40 text-muted-foreground border-border/50", icon: X },
};

export default function Transfers() {
  const [, setLocation] = useLocation();
  const { data: requests, isLoading } = useListMyTransfers({
    query: { queryKey: getListMyTransfersQueryKey(), refetchInterval: 30000 },
  });

  return (
    <div className="space-y-6 page-enter">
      <PageHeader
        title="Transfers"
        description="Send any asset to any destination — our team processes it for you."
        actions={
          <Button size="sm" onClick={() => setLocation("/transfers/new")}>
            <Send className="w-3.5 h-3.5 mr-1.5" /> New transfer
          </Button>
        }
      />

      {isLoading ? (
        <div className="space-y-3">
          {[...Array(2)].map((_, i) => <Skeleton key={i} className="h-24 w-full rounded-xl" />)}
        </div>
      ) : !requests || requests.length === 0 ? (
        <Card className="bg-card/50 backdrop-blur-sm border-border/50">
          <CardContent className="p-0">
            <EmptyState
              icon={Send}
              title="No transfers yet"
              description="Send crypto or fiat to a bank, wallet, or online payment provider. Our team handles the rest."
              className="border-0 rounded-none bg-transparent"
              action={<Button size="sm" onClick={() => setLocation("/transfers/new")}>Start a transfer</Button>}
            />
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {requests.map((r) => <TransferRow key={r.id} request={r} onOpen={() => setLocation(`/transfers/${r.id}`)} />)}
        </div>
      )}
    </div>
  );
}

function TransferRow({ request, onOpen }: { request: TransferRequest; onOpen: () => void }) {
  const destMeta = DEST_META[request.destinationType as keyof typeof DEST_META];
  const statusMeta = STATUS_META[request.status];
  const DestIcon = destMeta?.icon ?? Send;
  const StatusIcon = statusMeta?.icon ?? CircleDot;

  return (
    <button
      onClick={onOpen}
      className="w-full text-left rounded-xl bg-card/50 backdrop-blur-sm border border-border/50 hover:border-border hover:bg-card transition-all group p-4 sm:p-5"
    >
      <div className="flex items-start gap-3">
        <div className={cn("w-10 h-10 rounded-lg bg-secondary/40 border border-border/40 flex items-center justify-center shrink-0", destMeta?.color)}>
          <DestIcon className="w-4 h-4" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-3 mb-1">
            <div className="text-sm font-semibold tracking-tight">
              {request.sourceAmount} {request.sourceCurrency} → {destMeta?.label ?? request.destinationType}
            </div>
            <span className={cn("inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.1em] px-2 py-0.5 rounded-full border font-medium shrink-0", statusMeta?.color)}>
              <StatusIcon className="w-3 h-3" />
              {statusMeta?.label ?? request.status}
            </span>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-muted-foreground flex-wrap">
            <span className="flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {format(new Date(request.createdAt), "MMM d, HH:mm")}
            </span>
            {request.quotedTotal && (
              <span className="flex items-center gap-1 text-foreground/85">
                <DollarSign className="w-3 h-3" />
                {request.quotedTotal} {request.sourceCurrency}
              </span>
            )}
            {request.userMemo && (
              <span className="italic truncate max-w-[200px]">"{request.userMemo}"</span>
            )}
          </div>
        </div>
        <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors shrink-0 mt-2 hidden sm:block" />
      </div>
    </button>
  );
}

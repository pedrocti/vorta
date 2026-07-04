import { useState } from "react";
import { useLocation } from "wouter";
import { format } from "date-fns";
import {
  Send, ArrowRight, Clock, DollarSign, Check, X, Inbox,
  Bitcoin, Landmark, Banknote, Globe, Smartphone, CircleDot,
  Loader2 as SpinIcon, Sparkles, ShieldCheck, ShieldAlert,
} from "lucide-react";
import {
  useAdminListTransfers,
  getAdminListTransfersQueryKey,
} from "@workspace/api-client-react";
import type { TransferAdminRequest } from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

type StatusFilter = "OPEN" | "NEW" | "REVIEWING" | "QUOTED" | "PAID_HOLDING" | "PROCESSING" | "COMPLETED" | "REJECTED" | "CANCELLED" | "ALL";
type DestFilter = "CRYPTO_WALLET" | "BANK_WIRE" | "ACH" | "SEPA_INTERNATIONAL" | "ONLINE_PAYMENT" | "ALL";

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: "OPEN",         label: "All open" },
  { value: "NEW",          label: "New" },
  { value: "REVIEWING",    label: "Reviewing" },
  { value: "QUOTED",       label: "Quote sent" },
  { value: "PAID_HOLDING", label: "Paid (holding)" },
  { value: "PROCESSING",   label: "Processing" },
  { value: "COMPLETED",    label: "Completed" },
  { value: "REJECTED",     label: "Rejected" },
  { value: "CANCELLED",    label: "Cancelled" },
  { value: "ALL",          label: "All statuses" },
];

const DEST_OPTIONS: { value: DestFilter; label: string }[] = [
  { value: "ALL",                 label: "All destinations" },
  { value: "CRYPTO_WALLET",       label: "Crypto wallet" },
  { value: "BANK_WIRE",           label: "Bank wire" },
  { value: "ACH",                 label: "ACH" },
  { value: "SEPA_INTERNATIONAL",  label: "SEPA / International" },
  { value: "ONLINE_PAYMENT",      label: "Online payment" },
];

const DEST_META = {
  CRYPTO_WALLET:      { icon: Bitcoin,    label: "Crypto",    color: "text-amber-400 bg-amber-500/10 border-amber-400/30" },
  BANK_WIRE:          { icon: Landmark,   label: "Wire",      color: "text-sky-400 bg-sky-500/10 border-sky-400/30" },
  ACH:                { icon: Banknote,   label: "ACH",       color: "text-emerald-400 bg-emerald-500/10 border-emerald-400/30" },
  SEPA_INTERNATIONAL: { icon: Globe,      label: "SEPA/Intl", color: "text-purple-400 bg-purple-500/10 border-purple-400/30" },
  ONLINE_PAYMENT:     { icon: Smartphone, label: "Online",    color: "text-pink-400 bg-pink-500/10 border-pink-400/30" },
} as const;

const STATUS_META: Record<string, { label: string; color: string; icon: React.ComponentType<{ className?: string }> }> = {
  NEW:          { label: "New",         color: "bg-primary/10 text-primary border-primary/30",   icon: CircleDot },
  REVIEWING:    { label: "Reviewing",   color: "bg-primary/10 text-primary border-primary/30",   icon: Clock },
  QUOTED:       { label: "Quote sent",  color: "bg-warning/10 text-warning border-warning/30",   icon: DollarSign },
  PAID_HOLDING: { label: "Paid",        color: "bg-warning/10 text-warning border-warning/30",   icon: DollarSign },
  PROCESSING:   { label: "Processing",  color: "bg-primary/10 text-primary border-primary/30",   icon: SpinIcon },
  COMPLETED:    { label: "Completed",   color: "bg-success/10 text-success border-success/30",   icon: Check },
  REJECTED:     { label: "Rejected",    color: "bg-danger/10 text-danger border-danger/30",      icon: X },
  CANCELLED:    { label: "Cancelled",   color: "bg-secondary/40 text-muted-foreground border-border/50", icon: X },
};

export default function AdminTransfers() {
  const [, setLocation] = useLocation();
  const [status, setStatus] = useState<StatusFilter>("OPEN");
  const [dest, setDest] = useState<DestFilter>("ALL");

  const params = {
    ...(status !== "ALL" && status !== "OPEN" && { status }),
    ...(dest !== "ALL" && { destinationType: dest }),
  };
  const { data: rawRequests, isLoading } = useAdminListTransfers(params, {
    query: { queryKey: getAdminListTransfersQueryKey(params), refetchInterval: 20000 },
  });

  const requests = status === "OPEN"
    ? rawRequests?.filter((r) => !["COMPLETED", "REJECTED", "CANCELLED"].includes(r.status))
    : rawRequests;

  return (
    <div className="space-y-6 page-enter">
      <PageHeader
        title="Transfer Queue"
        description="Review and process user transfer requests. Each row is a distinct request."
      />

      <div className="flex flex-col sm:flex-row gap-3">
        <Select value={status} onValueChange={(v) => setStatus(v as StatusFilter)}>
          <SelectTrigger className="w-full sm:w-[200px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            {STATUS_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={dest} onValueChange={(v) => setDest(v as DestFilter)}>
          <SelectTrigger className="w-full sm:w-[220px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            {DEST_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <div className="text-xs text-muted-foreground self-center">
          {isLoading ? "…" : `${requests?.length ?? 0} ${requests?.length === 1 ? "request" : "requests"}`}
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-24 w-full rounded-xl" />)}
        </div>
      ) : !requests || requests.length === 0 ? (
        <Card className="bg-card/50 backdrop-blur-sm border-border/50">
          <CardContent className="p-0">
            <EmptyState
              icon={Inbox}
              title="No transfer requests"
              description="When users submit transfers, they'll appear here."
              className="border-0 rounded-none bg-transparent"
            />
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {requests.map((r) => <QueueRow key={r.id} request={r} onOpen={() => setLocation(`/admin/transfers/${r.id}`)} />)}
        </div>
      )}
    </div>
  );
}

function QueueRow({ request, onOpen }: { request: TransferAdminRequest; onOpen: () => void }) {
  const destMeta = DEST_META[request.destinationType as keyof typeof DEST_META];
  const statusMeta = STATUS_META[request.status];
  const DestIcon = destMeta?.icon ?? Send;
  const StatusIcon = statusMeta?.icon ?? CircleDot;
  const isVerified = request.userKycStatus === "APPROVED";

  return (
    <button
      onClick={onOpen}
      className="w-full text-left rounded-xl bg-card/50 backdrop-blur-sm border border-border/50 hover:border-border hover:bg-card transition-all group p-4 sm:p-5"
    >
      <div className="flex items-start gap-3">
        <div className={cn("w-10 h-10 rounded-lg border flex items-center justify-center shrink-0", destMeta?.color)}>
          <DestIcon className="w-4 h-4" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-3 mb-1 flex-wrap">
            <div className="min-w-0">
              <div className="text-sm font-semibold tracking-tight">
                {request.sourceAmount} {request.sourceCurrency} → {destMeta?.label}
              </div>
              <div className="text-[11px] text-muted-foreground truncate">
                {request.userName || request.userEmail} · {request.userEmail}
              </div>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap shrink-0">
              <span className={cn(
                "inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.1em] px-2 py-0.5 rounded-full border font-medium",
                isVerified
                  ? "bg-success/10 border-success/30 text-success"
                  : "bg-warning/10 border-warning/30 text-warning",
              )}>
                {isVerified ? <ShieldCheck className="w-3 h-3" /> : <ShieldAlert className="w-3 h-3" />}
                {isVerified ? "KYC" : "Unverified"}
              </span>
              <span className={cn("inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.1em] px-2 py-0.5 rounded-full border font-medium", statusMeta?.color)}>
                <StatusIcon className="w-3 h-3" />
                {statusMeta?.label ?? request.status}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-muted-foreground flex-wrap mt-2">
            <span className="flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {format(new Date(request.createdAt), "MMM d, HH:mm")}
            </span>
            {request.quotedTotal && (
              <span className="flex items-center gap-1 text-foreground/85">
                <DollarSign className="w-3 h-3" />
                Quote: {request.quotedTotal} {request.sourceCurrency}
              </span>
            )}
            {request.heldAmount && (
              <span className="flex items-center gap-1 text-success">
                Held: {request.heldAmount} {request.sourceCurrency}
              </span>
            )}
            {request.userMemo && (
              <span className="italic truncate max-w-[240px]">"{request.userMemo}"</span>
            )}
          </div>
        </div>
        <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors shrink-0 mt-2 hidden sm:block" />
      </div>
    </button>
  );
}

import { useState } from "react";
import { useLocation } from "wouter";
import { format } from "date-fns";
import {
  Gift, Plane, Ticket, Receipt, Inbox, ArrowRight, Clock,
  DollarSign, Check, X, CircleDot, MessageCircle, Sparkles,
  ShieldCheck, ShieldAlert,
} from "lucide-react";
import { useAdminListConciergeRequests, getAdminListConciergeRequestsQueryKey } from "@workspace/api-client-react";
import type { ConciergeAdminRequest } from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

type StatusFilter = "OPEN" | "NEW" | "CLARIFYING" | "QUOTED" | "PAID_HOLDING" | "FULFILLING" | "COMPLETED" | "CANCELLED" | "ALL";
type CategoryFilter = "GIFT" | "FLIGHT" | "EVENT" | "BILL_PAYMENT" | "ALL";

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: "OPEN",         label: "All open" },
  { value: "NEW",          label: "New" },
  { value: "CLARIFYING",   label: "Clarifying" },
  { value: "QUOTED",       label: "Quote sent" },
  { value: "PAID_HOLDING", label: "Paid (holding)" },
  { value: "FULFILLING",   label: "Fulfilling" },
  { value: "COMPLETED",    label: "Completed" },
  { value: "CANCELLED",    label: "Cancelled" },
  { value: "ALL",          label: "All statuses" },
];

const CATEGORY_OPTIONS: { value: CategoryFilter; label: string }[] = [
  { value: "ALL",          label: "All categories" },
  { value: "GIFT",         label: "Gift" },
  { value: "FLIGHT",       label: "Flight" },
  { value: "EVENT",        label: "Event" },
  { value: "BILL_PAYMENT", label: "Bill payment" },
];

const CATEGORY_META = {
  GIFT:         { icon: Gift,    label: "Gift",         color: "text-pink-400 bg-pink-500/10 border-pink-400/30" },
  FLIGHT:       { icon: Plane,   label: "Flight",       color: "text-sky-400 bg-sky-500/10 border-sky-400/30" },
  EVENT:        { icon: Ticket,  label: "Event",        color: "text-purple-400 bg-purple-500/10 border-purple-400/30" },
  BILL_PAYMENT: { icon: Receipt, label: "Bill payment", color: "text-emerald-400 bg-emerald-500/10 border-emerald-400/30" },
} as const;

const STATUS_META: Record<string, { label: string; color: string; icon: React.ComponentType<{ className?: string }> }> = {
  NEW:          { label: "New",              color: "bg-primary/10 text-primary border-primary/30",             icon: CircleDot },
  CLARIFYING:   { label: "Clarifying",       color: "bg-primary/10 text-primary border-primary/30",             icon: MessageCircle },
  QUOTED:       { label: "Quoted",           color: "bg-warning/10 text-warning border-warning/30",             icon: DollarSign },
  PAID_HOLDING: { label: "Paid",             color: "bg-warning/10 text-warning border-warning/30",             icon: DollarSign },
  FULFILLING:   { label: "Fulfilling",       color: "bg-primary/10 text-primary border-primary/30",             icon: Sparkles },
  COMPLETED:    { label: "Completed",        color: "bg-success/10 text-success border-success/30",             icon: Check },
  CANCELLED:    { label: "Cancelled",        color: "bg-danger/10 text-danger border-danger/30",                icon: X },
};

export default function AdminConcierge() {
  const [, setLocation] = useLocation();
  const [status, setStatus] = useState<StatusFilter>("OPEN");
  const [category, setCategory] = useState<CategoryFilter>("ALL");

  // OPEN = everything except COMPLETED and CANCELLED; achieved client-side after fetching all
  const params = {
    ...(status !== "ALL" && status !== "OPEN" && { status }),
    ...(category !== "ALL" && { category }),
  };
  const { data: rawRequests, isLoading } = useAdminListConciergeRequests(params, {
    query: {
      queryKey: getAdminListConciergeRequestsQueryKey(params),
      refetchInterval: 20000,
    },
  });

  const requests = status === "OPEN"
    ? rawRequests?.filter((r) => r.status !== "COMPLETED" && r.status !== "CANCELLED")
    : rawRequests;

  return (
    <div className="space-y-6 page-enter">
      <PageHeader
        title="Concierge Queue"
        description="Review and process user concierge requests. Each row is a distinct request."
      />

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="flex-1">
          <Select value={status} onValueChange={(v) => setStatus(v as StatusFilter)}>
            <SelectTrigger className="w-full sm:w-[220px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUS_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="flex-1">
          <Select value={category} onValueChange={(v) => setCategory(v as CategoryFilter)}>
            <SelectTrigger className="w-full sm:w-[220px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CATEGORY_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="text-xs text-muted-foreground self-center">
          {isLoading ? "…" : `${requests?.length ?? 0} ${requests?.length === 1 ? "request" : "requests"}`}
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-28 w-full rounded-xl" />)}
        </div>
      ) : !requests || requests.length === 0 ? (
        <Card className="bg-card/50 backdrop-blur-sm border-border/50">
          <CardContent className="p-0">
            <EmptyState
              icon={Inbox}
              title={status === "NEW" ? "No new requests" : "Nothing matches these filters"}
              description={
                status === "NEW"
                  ? "When users submit concierge requests, they'll appear here."
                  : "Try adjusting the filters."
              }
              className="border-0 rounded-none bg-transparent"
            />
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {requests.map((r) => <QueueRow key={r.id} request={r} onOpen={() => setLocation(`/admin/concierge/${r.id}`)} />)}
        </div>
      )}
    </div>
  );
}

function QueueRow({ request, onOpen }: { request: ConciergeAdminRequest; onOpen: () => void }) {
  const catMeta = CATEGORY_META[request.category as keyof typeof CATEGORY_META];
  const statusMeta = STATUS_META[request.status];
  const CatIcon = catMeta?.icon ?? Inbox;
  const StatusIcon = statusMeta?.icon ?? CircleDot;

  const isVerified = request.userKycStatus === "APPROVED";

  return (
    <button
      onClick={onOpen}
      className="w-full text-left rounded-xl bg-card/50 backdrop-blur-sm border border-border/50 hover:border-border hover:bg-card transition-all group p-4 sm:p-5"
    >
      <div className="flex items-start gap-3">
        <div className={cn("w-10 h-10 rounded-lg border flex items-center justify-center shrink-0", catMeta?.color)}>
          <CatIcon className="w-4 h-4" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-3 mb-1 flex-wrap">
            <div className="min-w-0">
              <div className="text-sm font-semibold tracking-tight truncate">{request.title}</div>
              <div className="text-[11px] text-muted-foreground truncate">
                {request.userName || request.userEmail}
                <span className="mx-1">·</span>
                {request.userEmail}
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
            {request.estimatedBudget && (
              <span className="flex items-center gap-1">
                Budget est: {request.estimatedBudget} USDT
              </span>
            )}
            {request.quotedAmount && (
              <span className="flex items-center gap-1 text-foreground/85">
                <DollarSign className="w-3 h-3" />
                Quote: {request.quotedAmount} USDT
              </span>
            )}
            {request.heldAmount && (
              <span className="flex items-center gap-1 text-success">
                Held: {request.heldAmount} USDT
              </span>
            )}
          </div>
        </div>
        <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors shrink-0 mt-2 hidden sm:block" />
      </div>
    </button>
  );
}

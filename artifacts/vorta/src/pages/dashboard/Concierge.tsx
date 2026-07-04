import { useState } from "react";
import { useLocation } from "wouter";
import { format } from "date-fns";
import {
  Gift, Plane, Ticket, Receipt, Inbox, ArrowRight, Clock,
  MessageCircle, DollarSign, Check, X, CircleDot, Sparkles,
} from "lucide-react";
import { useListMyConciergeRequests, getListMyConciergeRequestsQueryKey } from "@workspace/api-client-react";
import type { ConciergeRequest } from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const CATEGORY_META = {
  GIFT:         { icon: Gift,    label: "Gift",         color: "text-pink-400" },
  FLIGHT:       { icon: Plane,   label: "Flight",       color: "text-sky-400" },
  EVENT:        { icon: Ticket,  label: "Event",        color: "text-purple-400" },
  BILL_PAYMENT: { icon: Receipt, label: "Bill payment", color: "text-emerald-400" },
} as const;

const STATUS_META: Record<string, { label: string; color: string; icon: React.ComponentType<{ className?: string }> }> = {
  NEW:          { label: "Submitted",        color: "bg-secondary/40 text-muted-foreground border-border/50", icon: CircleDot },
  CLARIFYING:   { label: "Team responding",  color: "bg-primary/10 text-primary border-primary/30",            icon: MessageCircle },
  QUOTED:       { label: "Quote ready",      color: "bg-warning/10 text-warning border-warning/30",            icon: DollarSign },
  PAID_HOLDING: { label: "Funds held",       color: "bg-warning/10 text-warning border-warning/30",            icon: DollarSign },
  FULFILLING:   { label: "Fulfilling",       color: "bg-primary/10 text-primary border-primary/30",            icon: Sparkles },
  COMPLETED:    { label: "Completed",        color: "bg-success/10 text-success border-success/30",            icon: Check },
  CANCELLED:    { label: "Cancelled",        color: "bg-danger/10 text-danger border-danger/30",               icon: X },
};

export default function Concierge() {
  const [, setLocation] = useLocation();
  const { data: requests, isLoading } = useListMyConciergeRequests({
    query: { queryKey: getListMyConciergeRequestsQueryKey(), refetchInterval: 30000 },
  });

  const [filter, setFilter] = useState<"OPEN" | "CLOSED" | "ALL">("OPEN");

  const filtered = requests?.filter((r) => {
    if (filter === "ALL") return true;
    if (filter === "OPEN") return r.status !== "COMPLETED" && r.status !== "CANCELLED";
    return r.status === "COMPLETED" || r.status === "CANCELLED";
  });

  return (
    <div className="space-y-6 page-enter">
      <PageHeader
        title="My concierge requests"
        description="Track your gift, flight, event, and bill-payment requests."
      />

      {/* Quick launchers */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        <QuickLauncher icon={Gift}    label="Send a gift"    onClick={() => setLocation("/gift")} />
        <QuickLauncher icon={Plane}   label="Book a flight"  onClick={() => setLocation("/flight")} />
        <QuickLauncher icon={Ticket}  label="Event tickets"  onClick={() => setLocation("/tickets")} />
        <QuickLauncher icon={Receipt} label="Pay a bill"     onClick={() => setLocation("/bills")} />
      </div>

      {/* Filter tabs */}
      <div className="flex gap-1 border-b border-border/40 -mb-px">
        {(["OPEN", "CLOSED", "ALL"] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={cn(
              "px-3 py-2 text-xs font-medium transition-colors border-b-2",
              filter === f
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {f === "OPEN" ? "Open" : f === "CLOSED" ? "Closed" : "All"}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[...Array(2)].map((_, i) => <Skeleton key={i} className="h-24 w-full rounded-xl" />)}
        </div>
      ) : !filtered || filtered.length === 0 ? (
        <Card className="bg-card/50 backdrop-blur-sm border-border/50">
          <CardContent className="p-0">
            <EmptyState
              icon={Inbox}
              title={filter === "OPEN" ? "No open requests" : filter === "CLOSED" ? "No closed requests" : "No requests yet"}
              description={
                filter === "ALL"
                  ? "When you submit a request through one of the services above, it'll appear here."
                  : "Try a different filter or start a new request above."
              }
              className="border-0 rounded-none bg-transparent"
            />
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((r) => <RequestRow key={r.id} request={r} onOpen={() => setLocation(`/concierge/${r.id}`)} />)}
        </div>
      )}
    </div>
  );
}

function QuickLauncher({ icon: Icon, label, onClick }: { icon: React.ComponentType<{ className?: string }>; label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="rounded-xl bg-card/50 backdrop-blur-sm border border-border/50 hover:border-primary/40 hover:bg-card transition-all p-3 sm:p-4 text-left group"
    >
      <Icon className="w-4 h-4 text-primary mb-2 group-hover:scale-110 transition-transform" />
      <div className="text-xs font-medium">{label}</div>
    </button>
  );
}

function RequestRow({ request, onOpen }: { request: ConciergeRequest; onOpen: () => void }) {
  const catMeta = CATEGORY_META[request.category as keyof typeof CATEGORY_META];
  const statusMeta = STATUS_META[request.status];
  const CatIcon = catMeta?.icon ?? Inbox;
  const StatusIcon = statusMeta?.icon ?? CircleDot;

  return (
    <button
      onClick={onOpen}
      className="w-full text-left rounded-xl bg-card/50 backdrop-blur-sm border border-border/50 hover:border-border hover:bg-card transition-all group p-4 sm:p-5"
    >
      <div className="flex items-start gap-3">
        <div className={cn("w-10 h-10 rounded-lg bg-secondary/40 border border-border/40 flex items-center justify-center shrink-0", catMeta?.color)}>
          <CatIcon className="w-4 h-4" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-3 mb-1">
            <div className="text-sm font-semibold tracking-tight truncate">{request.title}</div>
            <span className={cn("inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.1em] px-2 py-0.5 rounded-full border font-medium shrink-0", statusMeta?.color)}>
              <StatusIcon className="w-3 h-3" />
              {statusMeta?.label ?? request.status}
            </span>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-muted-foreground flex-wrap">
            <span>{catMeta?.label ?? request.category}</span>
            <span className="flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {format(new Date(request.createdAt), "MMM d, HH:mm")}
            </span>
            {request.quotedAmount && (
              <span className="flex items-center gap-1 text-foreground/85">
                <DollarSign className="w-3 h-3" />
                {request.quotedAmount} USDT
              </span>
            )}
          </div>
        </div>
        <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors shrink-0 mt-2 hidden sm:block" />
      </div>
    </button>
  );
}

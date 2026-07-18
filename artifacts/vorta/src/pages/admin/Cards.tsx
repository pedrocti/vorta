import { useState } from "react";
import { useLocation } from "wouter";
import { format } from "date-fns";
import { CreditCard, Inbox } from "lucide-react";
import { useAdminListCards } from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

type StatusFilter = "ALL" | "PENDING" | "APPROVED" | "SHIPPED" | "ACTIVE" | "SUSPENDED" | "CLOSED" | "DECLINED" | "EXPIRED";

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: "ALL", label: "All statuses" },
  { value: "PENDING", label: "Pending review" },
  { value: "APPROVED", label: "Approved" },
  { value: "SHIPPED", label: "Shipped" },
  { value: "ACTIVE", label: "Active" },
  { value: "SUSPENDED", label: "Suspended" },
  { value: "CLOSED", label: "Closed" },
  { value: "DECLINED", label: "Declined" },
  { value: "EXPIRED", label: "Expired" },
];

export default function AdminCards() {
  const [, setLocation] = useLocation();
  const [status, setStatus] = useState<StatusFilter>("PENDING");

  const { data, isLoading } = useAdminListCards({
    ...(status !== "ALL" && { status }),
  });

  const items = data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Card Applications"
        description="Review, approve, decline, and manage card lifecycle."
      />

      <Select value={status} onValueChange={(v) => setStatus(v as StatusFilter)}>
        <SelectTrigger className="bg-background border-border/60 w-full sm:w-[220px]">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {STATUS_OPTIONS.map((opt) => (
            <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>

      {isLoading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-20 w-full rounded-xl" />)}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="No card applications"
          description={status === "ALL" ? "No applications exist yet." : `Nothing in ${status.toLowerCase()} status right now.`}
        />
      ) : (
        <div className="space-y-3">
          {items.map((item: any) => (
            <button
              key={item.id}
              onClick={() => setLocation(`/admin/cards/${item.id}`)}
              className="w-full text-left rounded-xl border border-border/60 bg-card/40 backdrop-blur-sm p-4 sm:p-5 hover:border-primary/40 hover:bg-card/60 active:bg-card/70 transition-all"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-primary/10 border border-primary/25 flex items-center justify-center shrink-0">
                    <CreditCard className="w-4 h-4 text-primary" strokeWidth={1.75} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-semibold text-foreground">{item.cardholderName}</div>
                    <div className="text-[11.5px] text-muted-foreground truncate">{item.userEmail}</div>
                  </div>
                </div>
                <StatusBadge status={item.status} className="text-[10px] h-5 px-1.5 shrink-0" />
              </div>
              <div className="flex items-center justify-between mt-3 pt-3 border-t border-border/40 text-[11px] text-muted-foreground">
                <span>{item.userKycStatus === "APPROVED" ? "KYC verified" : `KYC: ${item.userKycStatus}`}</span>
                <span>{format(new Date(item.createdAt), "MMM d, yyyy")}</span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

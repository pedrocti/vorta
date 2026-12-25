import { useState } from "react";
import { Link } from "wouter";
import { format } from "date-fns";
import { Store, ArrowRight } from "lucide-react";
import { useAdminListMerchantDeposits, getAdminListMerchantDepositsQueryKey } from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const FILTERS = [
  { id: "open", label: "Open" },
  { id: "REQUESTED", label: "Needs instructions" },
  { id: "PAID", label: "Needs verifying" },
  { id: "all", label: "All" },
];

// What the admin has to do next, by status.
const NEXT: Record<string, string> = {
  REQUESTED: "Send merchant details",
  INSTRUCTIONS_SENT: "Waiting for the user to pay",
  PAID: "Verify payment and approve",
};

export default function AdminMerchantDeposits() {
  const [filter, setFilter] = useState("open");
  const params = { status: filter };
  const { data, isLoading } = useAdminListMerchantDeposits(params, {
    query: { queryKey: getAdminListMerchantDepositsQueryKey(params), refetchInterval: 15000 },
  });

  return (
    <div className="space-y-6 page-enter">
      <PageHeader
        title="Merchant Deposits"
        description="Reply to merchant deposit requests with merchant details, then verify payments and credit USD."
      />

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button key={f.id} onClick={() => setFilter(f.id)}
            className={cn(
              "text-xs rounded-full border px-3 py-1.5 transition-colors",
              filter === f.id ? "border-primary/60 bg-primary/10 text-foreground" : "border-border/60 text-muted-foreground hover:text-foreground",
            )}>
            {f.label}
          </button>
        ))}
      </div>

      <Card className="bg-card/50 backdrop-blur-sm border-border/50">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16 w-full rounded-lg" />)}</div>
          ) : !data || data.length === 0 ? (
            <EmptyState icon={Store} title="Nothing here" description="Merchant deposit requests will appear here."
              className="border-0 rounded-none bg-transparent" />
          ) : (
            <div className="divide-y divide-border/50">
              {data.map((d) => (
                <Link key={d.id} href={`/admin/merchant-deposits/${d.id}`}>
                  <div className="p-4 sm:p-5 flex items-center justify-between gap-4 hover:bg-secondary/20 cursor-pointer">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="font-mono text-sm font-semibold">{d.requestedAmount} {d.currency}</span>
                        <StatusBadge status={d.status} className="text-[10px] h-5 px-1.5" />
                      </div>
                      <div className="text-sm text-foreground truncate">{d.userName || d.userEmail}</div>
                      <div className="text-xs text-muted-foreground truncate">{d.userEmail}</div>
                    </div>
                    <div className="text-right shrink-0 flex items-center gap-3">
                      <div>
                        <div className="text-xs text-foreground">{NEXT[d.status] ?? ""}</div>
                        <div className="text-[11px] text-muted-foreground">{format(new Date(d.updatedAt), "MMM d, HH:mm")}</div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-muted-foreground" />
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

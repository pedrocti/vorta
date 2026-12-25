import { useState } from "react";
import { Link } from "wouter";
import { formatDistanceToNow } from "date-fns";
import { LifeBuoy, ArrowRight } from "lucide-react";
import { useAdminListSupportTickets, getAdminListSupportTicketsQueryKey } from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusPill } from "@/components/support/SupportParts";
import { cn } from "@/lib/utils";

const FILTERS = [
  { id: "open", label: "Needs attention" },
  { id: "OPEN", label: "Waiting for us" },
  { id: "PENDING_USER", label: "Waiting for user" },
  { id: "RESOLVED", label: "Resolved" },
  { id: "all", label: "All" },
];

export default function AdminSupport() {
  const [filter, setFilter] = useState("open");
  const params = { status: filter };
  const { data, isLoading } = useAdminListSupportTickets(params, { query: { queryKey: getAdminListSupportTicketsQueryKey(params), refetchInterval: 20000 } });
  const counts = data?.counts ?? {};

  return (
    <div className="space-y-6 page-enter">
      <PageHeader title="Support Tickets" description="Customer tickets. Replies go to the customer by email and in their dashboard." />
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => {
          const n = f.id === "open" ? (counts["OPEN"] ?? 0) + (counts["PENDING_USER"] ?? 0) : f.id === "all" ? null : counts[f.id];
          return (
            <button key={f.id} onClick={() => setFilter(f.id)}
              className={cn("text-xs rounded-full border px-3 py-1.5 transition-colors",
                filter === f.id ? "border-primary/60 bg-primary/10 text-foreground" : "border-border/60 text-muted-foreground hover:text-foreground")}>
              {f.label}{n != null && n > 0 ? ` · ${n}` : ""}
            </button>
          );
        })}
      </div>
      <Card className="bg-card/50 backdrop-blur-sm border-border/50">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14 w-full rounded-lg" />)}</div>
          ) : !data || data.tickets.length === 0 ? (
            <EmptyState icon={LifeBuoy} title="No tickets here" description="Customer support tickets will appear here." className="border-0 rounded-none bg-transparent" />
          ) : (
            <div className="divide-y divide-border/50">
              {data.tickets.map((t) => (
                <Link key={t.id} href={`/admin/support/${t.id}`} className="flex items-center gap-4 px-5 py-4 hover:bg-secondary/30">
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium truncate">{t.subject}</div>
                    <div className="text-xs text-muted-foreground truncate mt-0.5">{t.reference} · {t.categoryLabel} · {t.user.name || t.user.email} · {formatDistanceToNow(new Date(t.lastMessageAt), { addSuffix: true })}</div>
                  </div>
                  <StatusPill status={t.status} />
                  <ArrowRight className="w-4 h-4 text-muted-foreground shrink-0" />
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

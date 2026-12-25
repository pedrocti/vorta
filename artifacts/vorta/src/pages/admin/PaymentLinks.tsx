import { useState } from "react";
import { Link } from "wouter";
import { formatDistanceToNow } from "date-fns";
import { Link2, Plus, ArrowRight } from "lucide-react";
import { useAdminListPaymentLinks } from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { PlStatusPill } from "@/components/payments/PaymentLinkParts";
import { cn } from "@/lib/utils";

const TABS = [
  { key: "open", label: "Open" },
  { key: "SUBMITTED", label: "To check" },
  { key: "CONFIRMED", label: "Paid" },
  { key: "EXPIRED", label: "Expired" },
  { key: "CANCELLED", label: "Cancelled" },
  { key: "all", label: "All" },
];

export default function AdminPaymentLinks() {
  const [tab, setTab] = useState("open");
  const { data, isLoading } = useAdminListPaymentLinks({ status: tab });
  const counts = data?.counts ?? {};
  const countFor = (k: string) => k === "open" ? (counts["ACTIVE"] ?? 0) + (counts["SUBMITTED"] ?? 0) : k === "all" ? undefined : counts[k];

  return (
    <div className="space-y-6 page-enter">
      <PageHeader title="Payment Links" description="Bill clients for concierge services and other payments, and confirm when they've paid."
        actions={<Button asChild><Link href="/admin/payment-links/new"><Plus className="w-4 h-4 mr-2" />New payment link</Link></Button>} />

      <div className="flex gap-1.5 overflow-x-auto pb-1" role="tablist">
        {TABS.map((t) => {
          const n = countFor(t.key);
          return (
            <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
              className={cn("shrink-0 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium border transition-colors",
                tab === t.key ? "bg-primary text-primary-foreground border-primary" : "border-border/60 text-muted-foreground hover:text-foreground")}>
              {t.label}{n ? <span className="ml-1.5 opacity-80">{n}</span> : null}
            </button>
          );
        })}
      </div>

      <Card className="bg-card/50 backdrop-blur-sm border-border/50">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-4 space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14 w-full" />)}</div>
          ) : !data?.links.length ? (
            <EmptyState icon={Link2} title="No payment links here" description="Create one to bill a client." />
          ) : (
            <ul className="divide-y divide-border/50">
              {data.links.map((l) => (
                <li key={l.id}>
                  <Link href={`/admin/payment-links/${l.id}`} className="flex items-center gap-4 p-4 hover:bg-white/[0.02] transition-colors">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-[11px] text-muted-foreground">{l.reference}</span>
                        <PlStatusPill status={l.status} />
                      </div>
                      <div className="text-sm font-medium mt-1 truncate">{l.title}</div>
                      <div className="text-[12px] text-muted-foreground mt-0.5 truncate">
                        {l.clientName} · {l.method === "CRYPTO" ? `${l.cryptoAsset}${l.cryptoNetwork ? ` (${l.cryptoNetwork})` : ""}` : "Merchant pay"} · created {formatDistanceToNow(new Date(l.createdAt), { addSuffix: true })}
                      </div>
                    </div>
                    <div className="font-mono text-sm font-semibold shrink-0">{l.amount} {l.currency}</div>
                    <ArrowRight className="w-4 h-4 text-muted-foreground shrink-0" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

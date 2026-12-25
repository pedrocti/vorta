import { useLocation } from "wouter";
import { format } from "date-fns";
import { ArrowLeft, ExternalLink, Clock, Inbox } from "lucide-react";
import { useListMyWithdrawals, getListMyWithdrawalsQueryKey, useListMyTransfers } from "@workspace/api-client-react";
import { Link } from "wouter";
import { CaretRight } from "@phosphor-icons/react";
import { methodByDest } from "@/components/withdraw/WithdrawParts";
import { formatAmount } from "@/lib/money";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { EmptyState } from "@/components/shared/EmptyState";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export default function WithdrawHistory() {
  const [, setLocation] = useLocation();
  const { data: withdrawals, isLoading } = useListMyWithdrawals({
    query: {
      queryKey: getListMyWithdrawalsQueryKey(),
      refetchInterval: 30000,
    },
  });

  // Bank wire, ACH, SEPA/SWIFT and online-wallet withdrawals run through the transfer flow.
  const { data: transfers } = useListMyTransfers();
  const external = (transfers ?? []).filter((t) => methodByDest(t.destinationType));

  return (
    <div className="space-y-6 page-enter">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" onClick={() => setLocation("/withdraw")}>
          <ArrowLeft className="w-4 h-4 mr-1" />Back
        </Button>
      </div>

      <PageHeader
        title="Withdrawal History"
        description="All your past and pending withdrawal requests."
        actions={
          <Button onClick={() => setLocation("/withdraw")} size="sm">
            New withdrawal
          </Button>
        }
      />

      {external.length > 0 && (
        <section aria-label="Bank and wallet withdrawals">
          <h2 className="text-sm font-semibold text-foreground mb-2 px-1">Bank &amp; wallet</h2>
          <Card className="bg-card/50 backdrop-blur-sm border-border/50">
            <CardContent className="p-0 divide-y divide-border/50">
              {external.map((t) => (
                <Link key={t.id} href={`/transfers/${t.id}`} className="flex items-center gap-3 p-4 hover:bg-white/[0.02] transition-colors">
                  <div className="min-w-0 flex-1">
                    <div className="font-mono text-sm font-semibold">{formatAmount(t.sourceAmount, t.sourceCurrency)}</div>
                    <div className="text-[12px] text-muted-foreground mt-0.5">
                      {methodByDest(t.destinationType)?.title} · {format(new Date(t.createdAt), "MMM d, yyyy")}
                    </div>
                  </div>
                  <span className="text-[10px] uppercase tracking-[0.1em] px-2 py-0.5 rounded-full border border-border/60 text-muted-foreground shrink-0">
                    {t.status.replace(/_/g, " ").toLowerCase()}
                  </span>
                  <CaretRight size={16} className="text-muted-foreground shrink-0" />
                </Link>
              ))}
            </CardContent>
          </Card>
        </section>
      )}

      {external.length > 0 && <h2 className="text-sm font-semibold text-foreground -mb-4 px-1">Crypto</h2>}
      <Card className="bg-card/50 backdrop-blur-sm border-border/50">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-3">
              {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-20 w-full rounded-lg" />)}
            </div>
          ) : !withdrawals || withdrawals.length === 0 ? (
            <EmptyState
              icon={Inbox}
              title={external.length ? "No crypto withdrawals yet" : "No withdrawals yet"}
              description="Your withdrawal requests will appear here once you submit them."
              className="border-0 rounded-none bg-transparent"
              action={
                <Button onClick={() => setLocation("/withdraw")} size="sm">
                  Make your first withdrawal
                </Button>
              }
            />
          ) : (
            <div className="divide-y divide-border/50">
              {withdrawals.map((w) => (
                <div key={w.id} className="p-4">
                  <div className="flex items-start justify-between gap-4 mb-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-mono text-sm font-semibold">
                          {w.amount} {w.asset}
                        </span>
                        <span className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground px-2 py-0.5 rounded-full bg-secondary/50 border border-border/50">
                          {w.network}
                        </span>
                      </div>
                      <code className="font-mono text-xs text-muted-foreground break-all">
                        {w.destinationAddress}
                      </code>
                    </div>
                    <StatusBadge status={w.status} />
                  </div>

                  <div className="mt-2 space-y-1 text-[11px] text-muted-foreground">
                    <div className="flex items-center gap-1.5">
                      <Clock className="w-3 h-3" />
                      <span>Submitted {format(new Date(w.createdAt), "MMM d, yyyy 'at' HH:mm")}</span>
                    </div>
                    {w.processedAt && (
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-3 h-3" />
                        <span>Processed {format(new Date(w.processedAt), "MMM d, yyyy 'at' HH:mm")}</span>
                      </div>
                    )}
                  </div>

                  {w.status === "APPROVED" && w.txHash && (
                    <div className="mt-3 rounded-lg border border-success/30 bg-success/5 p-2.5">
                      <div className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground mb-1">
                        Transaction hash
                      </div>
                      <div className="flex items-center gap-2">
                        <code className="font-mono text-xs text-foreground break-all flex-1">
                          {w.txHash}
                        </code>
                        <ExternalLink className="w-3 h-3 text-muted-foreground shrink-0" />
                      </div>
                      {w.adminNotes && (
                        <div className="text-[11px] text-muted-foreground mt-1.5 pt-1.5 border-t border-border/30">
                          Note: {w.adminNotes}
                        </div>
                      )}
                    </div>
                  )}

                  {w.status === "REJECTED" && w.rejectionReason && (
                    <div className="mt-3 rounded-lg border border-danger/30 bg-danger/5 p-2.5">
                      <div className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground mb-1">
                        Rejection reason
                      </div>
                      <div className="text-xs text-foreground">
                        {w.rejectionReason}
                      </div>
                      <div className="text-[11px] text-muted-foreground mt-1.5">
                        Your balance was refunded in full.
                      </div>
                    </div>
                  )}

                  <div className="text-[10px] text-muted-foreground/70 font-mono mt-2">
                    Ref: {w.reference}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

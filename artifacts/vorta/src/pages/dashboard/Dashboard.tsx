import { Link } from "wouter";
import { ArrowRight, Send, Wallet, Gift, ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { useGetDashboardSummary } from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { MoneyDisplay } from "@/components/shared/MoneyDisplay";
import { CurrencyBadge } from "@/components/shared/CurrencyBadge";
import { TransactionRow } from "@/components/shared/TransactionRow";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export default function Dashboard() {
  const { data: summary, isLoading } = useGetDashboardSummary();

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <PageHeader 
        title="Portfolio Overview" 
        description="Here's what's happening with your wealth today."
      />

      {isLoading || !summary ? (
        <div className="space-y-8">
          <Card className="bg-card/50 backdrop-blur-sm border-border/50">
            <CardContent className="p-8">
              <Skeleton className="h-4 w-32 mb-4" />
              <Skeleton className="h-12 w-64" />
            </CardContent>
          </Card>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[...Array(4)].map((_, i) => (
              <Skeleton key={i} className="h-24 w-full rounded-xl" />
            ))}
          </div>
        </div>
      ) : (
        <>
          <Card className="bg-card/50 backdrop-blur-sm border-border/50 overflow-hidden relative">
            <div className="absolute top-0 right-0 -mr-20 -mt-20 w-64 h-64 bg-primary/10 rounded-full blur-[80px] pointer-events-none" />
            <CardContent className="p-8">
              <p className="text-sm font-medium text-muted-foreground mb-2 flex items-center gap-2">
                Total Balance (USDT)
                <CurrencyBadge currency="USDT" />
              </p>
              <div className="flex items-baseline gap-2">
                <MoneyDisplay value={summary.totalBalanceUsdt} currency="USDT" size="xl" className="text-primary" />
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {summary.wallets.map((wallet) => (
              <Card key={wallet.id} className="bg-card/30 hover:bg-card/50 transition-colors border-border/50">
                <CardContent className="p-5 flex flex-col gap-2">
                  <div className="flex justify-between items-center mb-1">
                    <CurrencyBadge currency={wallet.currency} />
                  </div>
                  <MoneyDisplay value={wallet.balance} currency={wallet.currency} size="lg" />
                  {parseFloat(wallet.lockedBalance) > 0 && (
                    <p className="text-xs text-muted-foreground mt-1">
                      <MoneyDisplay value={wallet.lockedBalance} currency={wallet.currency} size="sm" className="inline" /> locked
                    </p>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 space-y-6">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold tracking-tight">Recent Activity</h3>
                <Button variant="ghost" size="sm" asChild className="text-muted-foreground hover:text-primary">
                  <Link href="/transactions">View All <ArrowRight className="w-4 h-4 ml-2" /></Link>
                </Button>
              </div>
              
              <Card className="bg-card/30 border-border/50">
                <CardContent className="p-0">
                  {summary.recentTransactions.length > 0 ? (
                    <div className="px-6 flex flex-col">
                      {summary.recentTransactions.map((tx) => (
                        <TransactionRow key={tx.id} transaction={tx} />
                      ))}
                    </div>
                  ) : (
                    <div className="p-8 text-center text-muted-foreground text-sm">
                      No recent transactions
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            <div className="space-y-6">
              <h3 className="text-lg font-semibold tracking-tight">Quick Actions</h3>
              <div className="grid grid-cols-2 gap-4">
                <Card className="bg-secondary hover:bg-secondary/80 border-border/50 transition-colors cursor-pointer group">
                  <Link href="/coming-soon">
                    <CardContent className="p-6 flex flex-col items-center justify-center text-center gap-3">
                      <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center group-hover:scale-110 transition-transform">
                        <ArrowUpRight className="w-5 h-5" />
                      </div>
                      <span className="font-medium text-sm">Send</span>
                    </CardContent>
                  </Link>
                </Card>
                <Card className="bg-secondary hover:bg-secondary/80 border-border/50 transition-colors cursor-pointer group">
                  <Link href="/coming-soon">
                    <CardContent className="p-6 flex flex-col items-center justify-center text-center gap-3">
                      <div className="w-12 h-12 rounded-full bg-success/10 text-success flex items-center justify-center group-hover:scale-110 transition-transform">
                        <ArrowDownLeft className="w-5 h-5" />
                      </div>
                      <span className="font-medium text-sm">Deposit</span>
                    </CardContent>
                  </Link>
                </Card>
                <Card className="bg-secondary hover:bg-secondary/80 border-border/50 transition-colors cursor-pointer group">
                  <Link href="/coming-soon">
                    <CardContent className="p-6 flex flex-col items-center justify-center text-center gap-3">
                      <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center group-hover:scale-110 transition-transform">
                        <Wallet className="w-5 h-5" />
                      </div>
                      <span className="font-medium text-sm">Invest</span>
                    </CardContent>
                  </Link>
                </Card>
                <Card className="bg-secondary hover:bg-secondary/80 border-border/50 transition-colors cursor-pointer group">
                  <Link href="/coming-soon">
                    <CardContent className="p-6 flex flex-col items-center justify-center text-center gap-3">
                      <div className="w-12 h-12 rounded-full bg-warning/10 text-warning flex items-center justify-center group-hover:scale-110 transition-transform">
                        <Gift className="w-5 h-5" />
                      </div>
                      <span className="font-medium text-sm">Gift</span>
                    </CardContent>
                  </Link>
                </Card>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

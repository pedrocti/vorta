import { Link } from "wouter";
import { useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight, ArrowUpRight, ArrowDownLeft,
  Plus, Repeat, Eye, EyeOff,
  TrendingUp, Wallet as WalletIcon, Gift, Plane, Ticket,
} from "lucide-react";
import { useGetDashboardSummary } from "@workspace/api-client-react";
import { MoneyDisplay } from "@/components/shared/MoneyDisplay";
import { CurrencyBadge } from "@/components/shared/CurrencyBadge";
import { TransactionRow } from "@/components/shared/TransactionRow";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

const quickActions = [
  { title: "Invest",        description: "Crypto, stocks & forex",   icon: TrendingUp, href: "/coming-soon" },
  { title: "Send Gift",     description: "Surprise someone",         icon: Gift,       href: "/coming-soon" },
  { title: "Book Flight",   description: "Domestic & international", icon: Plane,      href: "/coming-soon" },
  { title: "Event Tickets", description: "Sports, concerts & more",  icon: Ticket,     href: "/coming-soon" },
];

export default function Dashboard() {
  const { data: summary, isLoading } = useGetDashboardSummary();
  const [hidden, setHidden] = useState(false);

  if (isLoading || !summary) return <DashboardSkeleton />;

  const greeting = (() => {
    const h = new Date().getHours();
    if (h < 12) return "Good morning";
    if (h < 18) return "Good afternoon";
    return "Good evening";
  })();

  const dateLabel = new Date().toLocaleDateString(undefined, {
    weekday: "long", month: "long", day: "numeric",
  });

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
      className="space-y-5 relative"
    >
      {/* Greeting */}
      <div>
        <p className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground font-medium">
          {dateLabel}
        </p>
        <h1 className="text-lg font-semibold tracking-tight mt-1 text-foreground">
          {greeting}
        </h1>
      </div>

      {/* Hero balance */}
      <div className="surface-1 rounded-2xl p-6 hero-glow">
        <div className="space-y-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1 min-w-0 space-y-2.5">
              <div className="flex items-center gap-2">
                <p className="text-[10px] uppercase tracking-[0.12em] font-medium text-muted-foreground">
                  Total balance
                </p>
                <button
                  onClick={() => setHidden(v => !v)}
                  className="text-muted-foreground/70 hover:text-foreground transition-colors"
                  aria-label={hidden ? "Show balance" : "Hide balance"}
                >
                  {hidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                </button>
              </div>
              {hidden ? (
                <div className="font-mono text-[34px] md:text-[42px] font-medium tracking-tight leading-none text-foreground">
                  ••••••
                </div>
              ) : (
                <motion.div
                  key={summary.totalBalanceUsdt}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, ease: "easeOut" }}
                >
                  <MoneyDisplay
                    value={summary.totalBalanceUsdt}
                    currency="USDT"
                    size="hero"
                  />
                </motion.div>
              )}
              <p className="text-[11px] text-muted-foreground pt-0.5">
                USDT equivalent across all your wallets
              </p>
            </div>
            <CurrencyBadge currency="USDT" size="md" />
          </div>

          <div className="grid grid-cols-4 gap-2.5">
            <ActionButton icon={Plus}           label="Deposit"  href="/coming-soon" primary />
            <ActionButton icon={ArrowUpRight}   label="Send"     href="/coming-soon" />
            <ActionButton icon={ArrowDownLeft}  label="Withdraw" href="/coming-soon" />
            <ActionButton icon={Repeat}         label="Convert"  href="/coming-soon" />
          </div>
        </div>
      </div>

      {/* Per-currency cards — each tinted to its currency */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {summary.wallets.map((wallet) => (
          <div
            key={wallet.id}
            data-currency={wallet.currency}
            className="surface-tinted lift rounded-xl p-4 cursor-pointer"
          >
            <div className="flex items-center justify-between mb-3">
              <CurrencyBadge currency={wallet.currency} />
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground/70 font-medium">
                {wallet.currency === "USDT" ? "Stable" : "Fiat"}
              </span>
            </div>
            {hidden ? (
              <div className="font-mono text-lg font-medium tracking-tight text-foreground">••••</div>
            ) : (
              <MoneyDisplay value={wallet.balance} currency={wallet.currency} size="lg" />
            )}
            {parseFloat(wallet.lockedBalance) > 0 && !hidden && (
              <p className="text-[10px] text-muted-foreground mt-2">
                <MoneyDisplay
                  value={wallet.lockedBalance}
                  currency={wallet.currency}
                  size="sm"
                  className="inline text-muted-foreground"
                /> locked
              </p>
            )}
          </div>
        ))}
      </div>

      {/* Activity + Quick actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-2.5">
          <div className="flex items-center justify-between px-0.5">
            <h2 className="text-sm font-semibold tracking-tight text-foreground">Recent activity</h2>
            <Button variant="ghost" size="sm" asChild className="text-muted-foreground hover:text-foreground -mr-2 h-7 text-xs">
              <Link href="/transactions">
                View all
                <ArrowRight className="w-3 h-3 ml-1" strokeWidth={1.75} />
              </Link>
            </Button>
          </div>

          <div className="surface-1 rounded-xl overflow-hidden">
            {summary.recentTransactions.length > 0 ? (
              <div className="divide-y divide-border/60">
                {summary.recentTransactions.map((tx) => (
                  <div key={tx.id} className="px-4">
                    <TransactionRow transaction={tx} />
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-12 px-6 text-center">
                <div className="w-10 h-10 rounded-full bg-muted/50 flex items-center justify-center mx-auto mb-3 border border-border/40">
                  <WalletIcon className="w-4 h-4 text-muted-foreground" strokeWidth={1.5} />
                </div>
                <p className="text-[13px] font-medium text-foreground mb-1">No activity yet</p>
                <p className="text-[11px] text-muted-foreground max-w-[260px] mx-auto leading-relaxed">
                  Your deposits, withdrawals and transfers will appear here once you start moving funds.
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-2.5">
          <h2 className="text-sm font-semibold tracking-tight text-foreground px-0.5">Quick actions</h2>
          <div className="space-y-2">
            {quickActions.map((action) => (
              <Link key={action.title} href={action.href}>
                <div className="surface-1 lift rounded-xl p-3 flex items-center gap-2.5 cursor-pointer group">
                  <div className="w-9 h-9 rounded-lg bg-muted/50 flex items-center justify-center text-foreground group-hover:bg-primary/15 group-hover:text-primary transition-colors shrink-0">
                    <action.icon className="w-4 h-4" strokeWidth={1.6} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[12px] font-medium text-foreground leading-tight">{action.title}</div>
                    <div className="text-[10px] text-muted-foreground mt-0.5 leading-tight">{action.description}</div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-muted-foreground/60 group-hover:text-foreground transition-colors shrink-0" strokeWidth={1.75} />
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </motion.div>
  );
}

function ActionButton({
  icon: Icon, label, href, primary = false,
}: { icon: React.ElementType; label: string; href: string; primary?: boolean }) {
  return (
    <Link href={href}>
      <button className="surface-2 lift w-full flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-xl group">
        <div className={
          primary
            ? "w-9 h-9 rounded-full bg-primary text-primary-foreground flex items-center justify-center transition-transform group-hover:scale-[1.05] shadow-md"
            : "w-9 h-9 rounded-full bg-foreground text-background flex items-center justify-center transition-transform group-hover:scale-[1.05]"
        }>
          <Icon className="w-[15px] h-[15px]" strokeWidth={2} />
        </div>
        <span className="text-[10px] font-medium text-foreground">{label}</span>
      </button>
    </Link>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <Skeleton className="h-2.5 w-32" />
        <Skeleton className="h-5 w-40" />
      </div>
      <div className="surface-1 rounded-2xl p-6 space-y-5">
        <Skeleton className="h-2.5 w-24" />
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-2.5 w-56" />
        <div className="grid grid-cols-4 gap-2 pt-2">
          {[0,1,2,3].map(i => <Skeleton key={i} className="h-16 rounded-lg" />)}
        </div>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[0,1,2,3].map(i => <Skeleton key={i} className="h-24 rounded-xl" />)}
      </div>
    </div>
  );
}

import { Link } from "wouter";
import { useState, useMemo } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight, ArrowUpRight, ArrowDownLeft,
  Plus, Eye, EyeOff, CreditCard, Check, Loader2,
  TrendingUp, Wallet as WalletIcon, Gift, Plane, Ticket,
  ShieldCheck, Sparkles, Clock,
} from "lucide-react";
import {
  useGetDashboardSummary,
  useGetMe,
  useListMyCards,
  useListMyTransfers,
  getListMyCardsQueryKey,
} from "@workspace/api-client-react";
import { MoneyDisplay } from "@/components/shared/MoneyDisplay";
import { CurrencyBadge } from "@/components/shared/CurrencyBadge";
import { TransactionRow } from "@/components/shared/TransactionRow";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { VortaCard, VortaCardStyles } from "@/components/card/VortaCard";
import { cn } from "@/lib/utils";

const quickActions = [
  { title: "Invest",        description: "Curated platforms & education", icon: TrendingUp, href: "/invest" },
  { title: "Send Gift",     description: "Handled by our concierge",  icon: Gift,       href: "/gift" },
  { title: "Book Flight",   description: "Travel, handled for you",   icon: Plane,      href: "/flight" },
  { title: "Event Tickets", description: "Sports, concerts & more",  icon: Ticket,     href: "/tickets" },
];

const ACTIVE_CARD_STATUSES = ["APPROVED", "SHIPPED", "ACTIVE", "SUSPENDED"];

export default function Dashboard() {
  const { data: summary, isLoading } = useGetDashboardSummary();
  const { data: user } = useGetMe();
  const { data: cards } = useListMyCards({
    query: { queryKey: getListMyCardsQueryKey(), refetchInterval: 60000 },
  });
  const { data: transfers } = useListMyTransfers();

  const [hidden, setHidden] = useState(false);

  const nextAction = useMemo(() => {
    if (user?.kycStatus !== "APPROVED") {
      return { label: "Finish setting up", href: "/kyc" };
    }
    const pendingCard = cards?.find((c) => c.status === "SHIPPED");
    if (pendingCard) {
      return { label: "Activate your card", href: "/card" };
    }
    const awaitingQuote = transfers?.find((t) => t.status === "QUOTED");
    if (awaitingQuote) {
      return { label: "1 quote awaits", href: `/transfers/${awaitingQuote.id}` };
    }
    return null;
  }, [user, cards, transfers]);

  const activeCard = cards?.find((c) => ["PENDING", ...ACTIVE_CARD_STATUSES].includes(c.status));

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

  const firstName = user?.firstName ?? "";

  return (
    <div className="page-enter space-y-6">
      <VortaCardStyles />

      {/* Greeting */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground font-medium">
            {dateLabel}
          </p>
          <h1 className="text-lg font-semibold tracking-tight mt-1 text-foreground">
            {greeting}{firstName ? `, ${firstName}` : ""}
          </h1>
        </div>
        {nextAction && (
          <Link href={nextAction.href}>
            <button className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.1em] font-medium text-primary bg-primary/10 border border-primary/30 rounded-full px-3 py-1.5 hover:bg-primary/15 transition-all">
              {nextAction.label}
              <ArrowRight className="w-3 h-3" strokeWidth={2} />
            </button>
          </Link>
        )}
      </div>

      {/* Hero balance */}
      <Card className="hero-glow">
        <CardContent className="p-6 pt-6 space-y-6">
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
              {summary.pendingTransactions && summary.pendingTransactions.length > 0 && (
                <div className="space-y-1.5 pt-0.5 w-full">
                  {summary.pendingTransactions.map((tx, i) => {
                    const typeLabel: Record<string, string> = {
                      DEPOSIT: "Pending deposit",
                      WITHDRAWAL: "Pending withdrawal",
                      TRANSFER_IN: "Pending transfer in",
                      TRANSFER_OUT: "Pending transfer out",
                    };
                    const label = typeLabel[tx.type] || "Pending";
                    return (
                      <motion.div
                        key={tx.id}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.3, ease: "easeOut", delay: 0.1 + i * 0.05 }}
                        className="flex items-center justify-between gap-3 text-[11.5px] bg-warning/10 border border-warning/30 rounded-lg px-3 py-2 w-fit max-w-full"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Clock className="w-3.5 h-3.5 text-warning shrink-0" strokeWidth={2} />
                          <div className="min-w-0">
                            <div className="font-medium text-warning">{label}</div>
                            <div className="text-warning/80 truncate">{tx.description || "No source provided"}</div>
                          </div>
                        </div>
                        <div className="font-mono font-medium text-warning shrink-0">
                          {hidden ? "••••" : (
                            <MoneyDisplay value={tx.amount} currency={tx.currency} size="sm" className="text-warning" />
                          )}
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </div>
            <CurrencyBadge currency="USDT" size="md" />
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <ActionButton icon={Plus}           label="Deposit"  href="/deposit" primary />
            <ActionButton icon={ArrowUpRight}   label="Transfer" href="/transfers/new" />
            <ActionButton icon={ArrowDownLeft}  label="Withdraw" href="/withdraw" />
          </div>
        </CardContent>
      </Card>

      {/* CARD MOMENT — pride of place, right after hero */}
      <CardSlot
        activeCard={activeCard}
        userName={user ? `${user.firstName} ${user.lastName}`.trim() : ""}
        kycVerified={user?.kycStatus === "APPROVED"}
      />

      {/* Per-currency wallet cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {summary.wallets.map((wallet) => (
          <Card
            key={wallet.id}
            interactive
            data-currency={wallet.currency}
            className="surface-tinted"
          >
            <CardContent className="p-4 pt-4">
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
                  <MoneyDisplay value={wallet.lockedBalance} currency={wallet.currency} size="sm" className="inline text-muted-foreground" /> locked
                </p>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Quick actions rail — slim horizontal above activity */}
      <div className="space-y-2.5">
        <h2 className="text-sm font-semibold tracking-tight text-foreground px-0.5">Services</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {quickActions.map((action) => (
            <Link key={action.title} href={action.href}>
              <Card interactive className="group h-full">
                <CardContent className="p-3.5 flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-muted/50 flex items-center justify-center text-foreground group-hover:bg-primary/15 group-hover:text-primary transition-colors shrink-0">
                    <action.icon className="w-3.5 h-3.5" strokeWidth={1.6} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[12px] font-medium text-foreground leading-tight truncate">{action.title}</div>
                    <div className="text-[10px] text-muted-foreground mt-0.5 leading-tight truncate">{action.description}</div>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      </div>

      {/* Full-width activity */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">Recent activity</h2>
          <Button variant="ghost" size="sm" asChild className="text-muted-foreground hover:text-foreground -mr-2 h-7 text-xs">
            <Link href="/transactions">
              View all
              <ArrowRight className="w-3 h-3 ml-1" strokeWidth={1.75} />
            </Link>
          </Button>
        </div>

        <Card className="overflow-hidden">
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
        </Card>
      </div>
    </div>
  );
}

// ==========================================================================
// CARD SLOT — pride-of-place card moment on dashboard
// ==========================================================================
type MinimalCard = { id: string; status: string; cardholderName: string; cardLast4?: string | null; cardExpiry?: string | null; cardBrand?: string | null; createdAt: string; };

function CardSlot({ activeCard, userName, kycVerified }: {
  activeCard?: MinimalCard; userName: string; kycVerified: boolean;
}) {
  const hasCard = !!activeCard;

  const cardData = hasCard ? {
    cardholderName: activeCard.cardholderName,
    last4: activeCard.cardLast4 ?? "••••",
    expiry: activeCard.cardExpiry ?? "••/••",
    brand: (activeCard.cardBrand as "VISA" | "MASTERCARD") ?? "VISA",
  } : {
    cardholderName: userName || "YOUR NAME",
    last4: "••••",
    expiry: "••/••",
    brand: "VISA" as const,
  };

  const isPending = activeCard?.status === "PENDING";
  const isSuspended = activeCard?.status === "SUSPENDED";

  return (
    <Card className="overflow-hidden border-border/50">
      <CardContent className="p-6 sm:p-8">
        <div className="grid grid-cols-1 md:grid-cols-[minmax(320px,auto)_minmax(0,320px)] gap-6 md:gap-8 items-center md:justify-start">
          <div className="flex justify-center md:justify-start" onClick={(e) => e.stopPropagation()}>
            <VortaCard
              data={cardData}
              idle={!isPending}
              interactive={!isPending}
              muted={isPending || isSuspended || !hasCard}
            />
          </div>

          <div className="space-y-3 text-center md:text-left">
            {!hasCard && (
              <>
                <div className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.2em] text-primary bg-primary/10 border border-primary/30 rounded-full px-2 py-0.5 font-medium">
                  <Sparkles className="w-3 h-3" /> Vorta Card
                </div>
                <h2 className="text-xl sm:text-2xl font-semibold tracking-tight leading-tight text-foreground">
                  Your card,<br />on the way.
                </h2>
                <p className="text-sm text-muted-foreground leading-relaxed max-w-md mx-auto md:mx-0">
                  Spend anywhere Visa is accepted. Fund from any wallet balance.
                </p>
                <div className="pt-2">
                  <Link href="/card">
                    <Button size="sm" disabled={!kycVerified}>
                      {kycVerified ? "Apply now" : "Complete KYC to apply"}
                      <ArrowRight className="w-3.5 h-3.5 ml-1.5" strokeWidth={2} />
                    </Button>
                  </Link>
                </div>
              </>
            )}
            {isPending && (
              <>
                <div className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.2em] text-primary bg-primary/10 border border-primary/30 rounded-full px-2 py-0.5 font-medium">
                  <Loader2 className="w-3 h-3 animate-spin" /> Under review
                </div>
                <h2 className="text-lg sm:text-xl font-semibold tracking-tight leading-tight text-foreground">
                  Application received.
                </h2>
                <p className="text-sm text-muted-foreground leading-relaxed max-w-md mx-auto md:mx-0">
                  Our team is reviewing your application. We will email you when there's an update — usually within 3 business days.
                </p>
                <div className="pt-1">
                  <Link href="/card">
                    <Button size="sm" variant="ghost" className="text-muted-foreground">
                      View application
                      <ArrowRight className="w-3.5 h-3.5 ml-1" strokeWidth={2} />
                    </Button>
                  </Link>
                </div>
              </>
            )}
            {hasCard && !isPending && !isSuspended && (
              <>
                <div className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.2em] text-success bg-success/10 border border-success/30 rounded-full px-2 py-0.5 font-medium">
                  <Check className="w-3 h-3" /> {activeCard.status === "ACTIVE" ? "Active" : activeCard.status === "SHIPPED" ? "On the way" : "Approved"}
                </div>
                <h2 className="text-lg sm:text-xl font-semibold tracking-tight leading-tight text-foreground">
                  {activeCard.status === "ACTIVE" ? "Ready to spend." :
                   activeCard.status === "SHIPPED" ? "Card in transit." :
                   "Preparing your card."}
                </h2>
                <p className="text-sm text-muted-foreground leading-relaxed max-w-md mx-auto md:mx-0">
                  {activeCard.status === "ACTIVE"
                    ? `•••• ${activeCard.cardLast4} · Expires ${activeCard.cardExpiry}`
                    : activeCard.status === "SHIPPED"
                    ? "Your card is being delivered. Activate on arrival."
                    : "We are preparing your card for shipping."}
                </p>
                <div className="pt-1">
                  <Link href="/card">
                    <Button size="sm" variant="ghost" className="text-muted-foreground -ml-3">
                      Card details
                      <ArrowRight className="w-3.5 h-3.5 ml-1" strokeWidth={2} />
                    </Button>
                  </Link>
                </div>
              </>
            )}
            {isSuspended && (
              <>
                <div className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.2em] text-warning bg-warning/10 border border-warning/30 rounded-full px-2 py-0.5 font-medium">
                  Suspended
                </div>
                <h2 className="text-lg sm:text-xl font-semibold tracking-tight leading-tight text-foreground">
                  Card is frozen.
                </h2>
                <p className="text-sm text-muted-foreground leading-relaxed max-w-md mx-auto md:mx-0">
                  Contact support to resolve or request a replacement.
                </p>
                <div className="pt-1">
                  <Link href="/card">
                    <Button size="sm" variant="ghost" className="text-muted-foreground -ml-3">
                      View details
                      <ArrowRight className="w-3.5 h-3.5 ml-1" strokeWidth={2} />
                    </Button>
                  </Link>
                </div>
              </>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function ActionButton({
  icon: Icon, label, href, primary = false,
}: { icon: React.ElementType; label: string; href: string; primary?: boolean }) {
  return (
    <Link href={href}>
      <button className="w-full flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-xl bg-muted/40 hover:bg-muted/70 border border-border/40 hover:border-border transition-all duration-150 group">
        <div className={
          primary
            ? "w-9 h-9 rounded-full bg-primary text-primary-foreground flex items-center justify-center transition-transform group-hover:scale-[1.05] shadow-[0_4px_12px_-2px_hsl(var(--primary)/0.45)]"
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
    <div className="page-enter space-y-6">
      <div className="space-y-1.5">
        <Skeleton className="h-2.5 w-32" />
        <Skeleton className="h-5 w-40" />
      </div>
      <Card><CardContent className="p-6 pt-6 space-y-5">
        <Skeleton className="h-2.5 w-24" />
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-2.5 w-56" />
        <div className="grid grid-cols-3 gap-2 pt-2">
          {[0,1,2].map(i => <Skeleton key={i} className="h-16 rounded-lg" />)}
        </div>
      </CardContent></Card>
      <Card><CardContent className="p-6"><div className="grid grid-cols-1 md:grid-cols-[auto,1fr] gap-6 items-center">
        <Skeleton className="w-full max-w-[320px] aspect-[1.586/1] rounded-2xl" />
        <div className="space-y-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-3 w-80" />
        </div>
      </div></CardContent></Card>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[0,1,2,3].map(i => <Skeleton key={i} className="h-24 rounded-xl" />)}
      </div>
    </div>
  );
}

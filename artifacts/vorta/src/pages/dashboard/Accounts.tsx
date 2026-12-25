import { useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, DotsThree, Clock } from "@phosphor-icons/react";
import {
  useGetDashboardSummary,
  useGetMe,
  useGetTransactions,
  getGetTransactionsQueryKey,
} from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { formatAmount, CURRENCY_NAMES, splitAmount } from "@/lib/money";
import { openMoreMenu } from "@/components/layout/FloatingActionMenu";
import {
  AvailableBalanceCard, ActionRow, ACCOUNT_ACTIONS, SectionHeader, TxList, SpendInsight,
  useHiddenBalance, accountName, surface,
} from "@/components/home/HomeParts";
import { cn } from "@/lib/utils";

function initialCurrency() {
  return new URLSearchParams(window.location.search).get("currency");
}

export default function Accounts() {
  const { data: summary, isLoading } = useGetDashboardSummary();
  const { data: user } = useGetMe();
  const [hidden, toggleHidden] = useHiddenBalance();
  const [chosen, setChosen] = useState<string | null>(initialCurrency);

  const overview = summary?.overview;
  const accounts = overview?.accounts ?? [];
  const account = accounts.find((a) => a.currency === chosen) ?? accounts.find((a) => a.isPrimary) ?? accounts[0];
  const currency = account?.currency ?? overview?.currency ?? "USD";

  const params = { page: 1, limit: 6, currency };
  const { data: txs } = useGetTransactions(params, {
    query: { queryKey: getGetTransactionsQueryKey(params), enabled: !!account },
  });

  if (isLoading || !overview || !account) {
    return (
      <div className="space-y-6 max-w-2xl mx-auto">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-[150px] w-full rounded-[24px]" />
        <div className="grid grid-cols-4 gap-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[88px] rounded-[20px]" />)}</div>
        <Skeleton className="h-[300px] w-full rounded-[24px]" />
      </div>
    );
  }

  const choose = (c: string) => {
    setChosen(c);
    const url = new URL(window.location.href);
    url.searchParams.set("currency", c);
    window.history.replaceState(null, "", url);
  };
  const isPrimary = account.isPrimary;
  const pendingCredit = !splitAmount(account.lockedBalance, currency).isZero;

  return (
    <div className="page-enter mx-auto w-full max-w-[1160px] flex flex-col gap-8">
      <header className="grid grid-cols-[40px_1fr_40px] items-center lg:max-w-none">
        <Link href="/dashboard" aria-label="Back to home" className="w-10 h-10 -ml-2 flex items-center justify-center text-foreground hover:text-primary">
          <ArrowLeft size={24} />
        </Link>
        <div className="text-center min-w-0">
          <h1 className="text-[19px] font-semibold tracking-[-0.02em] text-foreground truncate">{accountName(currency, isPrimary)}</h1>
          <p className="text-[14px] text-muted-foreground truncate">
            {isPrimary && user?.username ? `@${user.username}` : CURRENCY_NAMES[currency] ?? currency}
          </p>
        </div>
        <button type="button" onClick={openMoreMenu} aria-label="More options"
          className="w-10 h-10 -mr-2 justify-self-end flex items-center justify-center text-foreground hover:text-primary">
          <DotsThree size={26} weight="bold" />
        </button>
      </header>

      {accounts.length > 1 && (
        <div className="flex gap-2 overflow-x-auto -mx-1 px-1 pb-1" role="tablist" aria-label="Accounts">
          {accounts.map((a) => (
            <button key={a.walletId} role="tab" aria-selected={a.currency === currency} onClick={() => choose(a.currency)}
              className={cn(
                "shrink-0 rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-colors",
                a.currency === currency ? "border-primary/60 bg-primary/10 text-foreground" : "border-white/[0.08] text-muted-foreground hover:text-foreground",
              )}>
              {a.isPrimary ? "Main" : a.currency} · {hidden ? "••••" : formatAmount(a.balance, a.currency)}
            </button>
          ))}
        </div>
      )}

      <div className="grid gap-y-8 lg:grid-cols-[minmax(0,1fr)_420px] lg:gap-x-12">
      <div className="flex flex-col gap-8 min-w-0">
      <AvailableBalanceCard value={account.balance} currency={currency} hidden={hidden} onToggle={toggleHidden}>
        {(pendingCredit || (isPrimary && (overview.pending.depositsInReview > 0 || !splitAmount(overview.held.total, currency).isZero))) && (
          <div className="flex flex-wrap gap-2 pt-1">
            {pendingCredit && <Chip>{hidden ? "••••" : formatAmount(account.lockedBalance, currency)} pending</Chip>}
            {isPrimary && overview.pending.depositsInReview > 0 && (
              <Chip>{overview.pending.depositsInReview} deposit{overview.pending.depositsInReview > 1 ? "s" : ""} in review</Chip>
            )}
            {isPrimary && !splitAmount(overview.held.total, currency).isZero && (
              <Chip>{hidden ? "••••" : formatAmount(overview.held.total, currency)} held</Chip>
            )}
          </div>
        )}
      </AvailableBalanceCard>

      <ActionRow actions={ACCOUNT_ACTIONS} />

      {isPrimary && overview.held.items.length > 0 && (
        <div className={cn(surface, "p-5 space-y-3")}>
          <div className="text-[13px] font-medium text-foreground">Held for requests in progress</div>
          {overview.held.items.map((h) => (
            <div key={`${h.kind}-${h.id}`} className="flex items-center justify-between gap-3 text-[13px]">
              <span className="text-muted-foreground truncate">{h.label}</span>
              <span className="font-medium text-foreground tabular-nums">{hidden ? "••••" : formatAmount(h.amount, currency)}</span>
            </div>
          ))}
        </div>
      )}

      {isPrimary && <div className="hidden lg:block"><SpendInsight overview={overview} hidden={hidden} /></div>}
      </div>

      <div className="flex flex-col gap-8 min-w-0">
        <section>
          <SectionHeader title="Recent Transactions" href={`/transactions`} />
          <TxList transactions={txs?.transactions ?? []} hidden={hidden} />
        </section>
        {isPrimary && <div className="lg:hidden"><SpendInsight overview={overview} hidden={hidden} /></div>}
      </div>
      </div>
    </div>
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-3 py-1 text-[12.5px] text-muted-foreground">
      <Clock size={14} weight="duotone" className="text-primary" /> {children}
    </span>
  );
}

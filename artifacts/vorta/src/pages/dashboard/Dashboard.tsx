import { useMemo } from "react";
import { Link } from "wouter";
import { ArrowRight, ShieldCheck } from "lucide-react";
import {
  useGetDashboardSummary,
  useGetMe,
  useListMyCards,
  useListMyTransfers,
  getListMyCardsQueryKey,
} from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import {
  BalanceCard, QuickActions, HOME_ACTIONS, SectionHeader, AccountsList, PromoCard,
  TxList, SpendInsight, useHiddenBalance,
} from "@/components/home/HomeParts";

const ACTIVE_CARD_STATUSES = ["PENDING", "APPROVED", "SHIPPED", "ACTIVE", "SUSPENDED"];

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export default function Dashboard() {
  const { data: summary, isLoading } = useGetDashboardSummary();
  const { data: user } = useGetMe();
  const { data: cards } = useListMyCards({ query: { queryKey: getListMyCardsQueryKey(), refetchInterval: 60000 } });
  const { data: transfers } = useListMyTransfers();
  const [hidden, toggleHidden] = useHiddenBalance();

  // The one thing this user should do next, if anything.
  const nextAction = useMemo(() => {
    if (user && user.kycStatus !== "APPROVED") return { label: "Verify your identity to unlock transfers and your card", href: "/kyc" };
    if (cards?.some((c) => c.status === "SHIPPED")) return { label: "Your card has shipped. Activate it when it arrives", href: "/card" };
    const quote = transfers?.find((t) => t.status === "QUOTED");
    if (quote) return { label: "A transfer quote is waiting for you", href: `/transfers/${quote.id}` };
    return null;
  }, [user, cards, transfers]);

  if (isLoading || !summary?.overview) return <DashboardSkeleton />;
  const overview = summary.overview;
  const hasCard = !!cards?.some((c) => ACTIVE_CARD_STATUSES.includes(c.status));

  return (
    <div className="page-enter grid gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)] lg:gap-8">
      <div className="space-y-6 min-w-0">
        <header className="space-y-1 px-1">
          <h1 className="text-[24px] sm:text-[26px] font-bold tracking-[-0.025em] text-foreground">
            {greeting()}{user?.firstName ? `, ${user.firstName}` : ""} <span aria-hidden="true">👋</span>
          </h1>
          <p className="text-[15px] text-muted-foreground">Here's your account overview.</p>
        </header>

        {nextAction && (
          <Link href={nextAction.href}
            className="flex items-center gap-3 rounded-2xl border border-primary/25 bg-primary/[0.07] px-4 py-3 text-[13.5px] text-foreground hover:bg-primary/[0.11] transition-colors">
            <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
            <span className="flex-1">{nextAction.label}</span>
            <ArrowRight className="w-4 h-4 text-primary shrink-0" />
          </Link>
        )}

        <BalanceCard overview={overview} hidden={hidden} onToggle={toggleHidden} />
        <QuickActions actions={HOME_ACTIONS} />

        <div className="space-y-3.5">
          <SectionHeader title="My Accounts" href="/accounts" />
          <AccountsList overview={overview} hidden={hidden} username={user?.username} />
        </div>

        <PromoCard hasCard={hasCard} />
      </div>

      {/* On large screens the account activity sits beside the overview. */}
      <aside className="hidden lg:block space-y-6 min-w-0 lg:pt-[76px]">
        <div className="space-y-3.5">
          <SectionHeader title="Recent Transactions" href="/transactions" />
          <TxList transactions={summary.recentTransactions.slice(0, 5)} hidden={hidden} />
        </div>
        <SpendInsight overview={overview} hidden={hidden} />
      </aside>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="page-enter space-y-6 max-w-2xl">
      <div className="space-y-2 px-1">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-4 w-44" />
      </div>
      <Skeleton className="h-[214px] w-full rounded-[24px]" />
      <div className="grid grid-cols-4 gap-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[88px] rounded-[20px]" />)}</div>
      <Skeleton className="h-6 w-40" />
      <Skeleton className="h-[140px] w-full rounded-[24px]" />
    </div>
  );
}

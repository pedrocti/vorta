import { useMemo } from "react";
import { Link } from "wouter";
import { ArrowRight, ShieldCheck, Lifebuoy, Receipt } from "@phosphor-icons/react";
import {
  useGetDashboardSummary,
  useGetMe,
  useListMyCards,
  useListMyTransfers,
  useGetSavings,
  useListMyPaymentLinks,
  getListMyCardsQueryKey,
} from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { openLiveChat } from "@/lib/liveChat";
import {
  BalanceCard, ActionRow, HOME_ACTIONS, SERVICE_ACTIONS, SectionHeader, AccountsList, PromoCard,
  TxList, SpendInsight, useHiddenBalance, surface, type PromoKind,
} from "@/components/home/HomeParts";
import { cn } from "@/lib/utils";

const ACTIVE_CARD_STATUSES = ["PENDING", "APPROVED", "SHIPPED", "ACTIVE", "SUSPENDED"];

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export default function Dashboard() {
  const { data: summary, isLoading, isError, refetch, isFetching } = useGetDashboardSummary();
  const { data: user } = useGetMe();
  const { data: cards } = useListMyCards({ query: { queryKey: getListMyCardsQueryKey(), refetchInterval: 60000 } });
  const { data: transfers } = useListMyTransfers();
  const { data: savings } = useGetSavings();
  const [hidden, toggleHidden] = useHiddenBalance();
  const { data: myLinks } = useListMyPaymentLinks();
  const dueLinks = myLinks?.links.filter((l) => l.status === "ACTIVE" || l.status === "SUBMITTED");

  // The one thing this user should do next, if anything.
  const nextAction = useMemo(() => {
    if (user && user.kycStatus !== "APPROVED") return { label: "Verify your identity to unlock transfers and your card", href: "/kyc" };
    if (cards?.some((c) => c.status === "SHIPPED")) return { label: "Your card has shipped. Activate it when it arrives", href: "/card" };
    const quote = transfers?.find((t) => t.status === "QUOTED");
    if (quote) return { label: "A transfer quote is waiting for you", href: `/transfers/${quote.id}` };
    return null;
  }, [user, cards, transfers]);

  // A failed load says so and offers a retry, instead of showing the skeleton forever.
  if (isError && !summary) {
    return (
      <div className="page-enter mx-auto w-full max-w-[560px] pt-10">
        <div className={cn(surface, "p-8 flex flex-col items-center text-center gap-4")} role="alert">
          <h1 className="text-[20px] font-semibold tracking-[-0.02em]">Your dashboard didn't load</h1>
          <p className="text-[13.5px] text-muted-foreground">Check your connection and try again. Your money is safe; this only affects what's shown.</p>
          <button type="button" onClick={() => refetch()} disabled={isFetching}
            className="rounded-full bg-primary px-5 py-2.5 text-[14px] font-semibold text-primary-foreground disabled:opacity-60">
            {isFetching ? "Trying again…" : "Try again"}
          </button>
        </div>
      </div>
    );
  }
  if (isLoading || !summary?.overview) return <DashboardSkeleton />;
  const overview = summary.overview;
  const hasCard = !!cards?.some((c) => ACTIVE_CARD_STATUSES.includes(c.status));

  // One promotion, always a real product on its real terms.
  const bestApr = savings ? Math.max(Number(savings.settings.flexibleApr), Number(savings.settings.lockedApr)) : 0;
  const promo: PromoKind = savings?.settings.enabled && bestApr > 0 && overview.savings.activePlans === 0
    ? { kind: "savings", apr: String(bestApr) }
    : hasCard ? { kind: "concierge" } : { kind: "card" };

  return (
    <div className="page-enter mx-auto w-full max-w-[1160px]">
      <header className="px-1 mb-6 lg:mb-8">
        <h1 className="text-[24px] sm:text-[28px] font-bold tracking-[-0.03em] text-foreground">
          {greeting()}{user?.firstName ? `, ${user.firstName}` : ""} <span aria-hidden="true">👋</span>
        </h1>
        <p className="text-[15px] text-muted-foreground mt-1">Here's your account overview.</p>
      </header>

      <div className="flex flex-col gap-9 min-w-0">
        {/* Payment requests an admin sent this client (e.g. for a concierge service). */}
        {(dueLinks ?? []).map((l) => (
          <a key={l.code} href={`/pay/${l.code}`}
            className="-mb-3 flex items-center gap-3 rounded-2xl bg-primary/[0.08] ring-1 ring-inset ring-primary/25 px-4 py-3.5 text-[13.5px] text-foreground hover:bg-primary/[0.12] transition-colors">
            <Receipt size={18} weight="duotone" className="text-primary shrink-0" />
            <span className="flex-1 min-w-0">
              <span className="block font-medium truncate">{l.status === "SUBMITTED" ? "Payment being checked" : "Payment due"} · {l.title}</span>
              <span className="block text-[12px] text-muted-foreground">{l.amount} {l.currency} · {l.reference}</span>
            </span>
            <span className="text-primary text-[13px] font-semibold shrink-0">{l.status === "SUBMITTED" ? "View" : "Pay now"}</span>
          </a>
        ))}

        {nextAction && (
          <Link href={nextAction.href}
            className="-mb-3 flex items-center gap-3 rounded-2xl bg-primary/[0.08] ring-1 ring-inset ring-primary/20 px-4 py-3.5 text-[13.5px] text-foreground hover:bg-primary/[0.12] transition-colors">
            <ShieldCheck size={18} weight="duotone" className="text-primary shrink-0" />
            <span className="flex-1">{nextAction.label}</span>
            <ArrowRight size={16} weight="bold" className="text-primary shrink-0" />
          </Link>
        )}

        <BalanceCard overview={overview} hidden={hidden} onToggle={toggleHidden} />
        <ActionRow actions={HOME_ACTIONS} framed />

        <section>
          <SectionHeader title="My Accounts" href="/accounts" />
          <AccountsList overview={overview} hidden={hidden} username={user?.username} />
        </section>

        <PromoCard promo={promo} />

        <section>
          <SectionHeader title="Services" />
          <ActionRow actions={SERVICE_ACTIONS} highlightFirst={false} size={52} framed />
        </section>

        <section className="-mt-3 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-[22px] bg-white/[0.03] ring-1 ring-inset ring-white/[0.06] px-5 py-4">
          <Lifebuoy size={22} weight="duotone" className="text-primary shrink-0" />
          <span className="flex-1 min-w-[160px]">
            <span className="block text-[14.5px] font-medium">Need help?</span>
            <span className="block text-[12.5px] text-muted-foreground">Chat with us now if it's urgent, or open a ticket.</span>
          </span>
          <span className="flex gap-2">
            <button type="button" onClick={() => openLiveChat({ name: user ? `${user.firstName} ${user.lastName}`.trim() : undefined, email: user?.email })}
              className="inline-flex items-center gap-1.5 rounded-full bg-[linear-gradient(135deg,#f8cd74,#eaa935)] px-4 py-2 text-[13px] font-semibold text-[#1d180d]">
              <span className="w-2 h-2 rounded-full bg-[#1f8f4e]" aria-hidden="true" /> Chat now
            </button>
            <Link href="/support" className="inline-flex items-center rounded-full ring-1 ring-inset ring-white/[0.12] px-4 py-2 text-[13px] font-medium hover:bg-white/[0.05]">
              Open a ticket
            </Link>
          </span>
        </section>

        {/* Account activity at the bottom: side by side on large screens, stacked on phones. */}
        <div className="grid gap-9 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-x-10 xl:gap-x-12 lg:items-start">
          <section className="min-w-0">
            <SectionHeader title="Recent Transactions" href="/transactions" action="See all" />
            <TxList transactions={summary.recentTransactions.slice(0, 3)} hidden={hidden} />
          </section>
          <div className="min-w-0">
            <SpendInsight overview={overview} hidden={hidden} />
          </div>
        </div>
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="page-enter space-y-8 max-w-2xl">
      <div className="space-y-2 px-1">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-4 w-44" />
      </div>
      <Skeleton className="h-[232px] w-full rounded-[26px]" />
      <div className="grid grid-cols-4 gap-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14 w-14 mx-auto rounded-full" />)}</div>
      <Skeleton className="h-6 w-40" />
      <Skeleton className="h-[140px] w-full rounded-[24px]" />
    </div>
  );
}

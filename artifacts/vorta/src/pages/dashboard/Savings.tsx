import { useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, Plus, Lock, PiggyBank, CaretDown } from "@phosphor-icons/react";
import { useGetSavings } from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { surface, IconChip, Amount, EyeToggle, useHiddenBalance, SectionHeader } from "@/components/home/HomeParts";
import { PlanCard } from "@/components/savings/SavingsParts";
import { formatAmount } from "@/lib/money";
import { cn } from "@/lib/utils";

export default function Savings() {
  const { data, isLoading } = useGetSavings();
  const [hidden, toggleHidden] = useHiddenBalance();
  const [showPast, setShowPast] = useState(false);

  if (isLoading || !data) {
    return (
      <div className="mx-auto max-w-[1160px] space-y-8">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-[200px] w-full rounded-[26px]" />
        <Skeleton className="h-[120px] w-full rounded-[26px]" />
      </div>
    );
  }
  const { settings, plans, totals } = data;
  const active = plans.filter((p) => p.status === "ACTIVE");
  const past = plans.filter((p) => p.status !== "ACTIVE");

  return (
    <div className="page-enter mx-auto w-full max-w-[1160px] flex flex-col gap-8">
      <header className="grid grid-cols-[40px_1fr_40px] items-center">
        <Link href="/dashboard" aria-label="Back to home" className="w-10 h-10 -ml-2 flex items-center justify-center text-foreground hover:text-primary">
          <ArrowLeft size={24} />
        </Link>
        <div className="text-center">
          <h1 className="text-[19px] font-semibold tracking-[-0.02em]">HiveSave</h1>
          <p className="text-[13.5px] text-muted-foreground">Put money aside and earn on it</p>
        </div>
        <span />
      </header>

      <div className="grid gap-y-8 lg:grid-cols-[minmax(0,1fr)_420px] lg:gap-x-12">
        <div className="flex flex-col gap-8 min-w-0">
          {/* Total saved */}
          <section className={cn(surface, "relative overflow-hidden px-6 py-7 sm:px-8")}>
            <img src="/hero-bee.webp" alt="" aria-hidden="true" className="absolute -right-2 -bottom-2 w-[130px] sm:w-[150px] opacity-90" />
            <div className="relative z-10 flex flex-col gap-4 max-w-[70%]">
              <div className="flex items-center gap-2 text-[14.5px] text-muted-foreground">Total saved <EyeToggle hidden={hidden} onToggle={toggleHidden} /></div>
              <div className="text-foreground whitespace-nowrap"><Amount value={totals.balance} currency="USD" hidden={hidden} size="hero" /></div>
              <div className="flex flex-wrap gap-2 text-[12.5px]">
                {parseFloat(totals.interestEarned) > 0 && !hidden && (
                  <span className="rounded-full bg-success/14 text-success px-3 py-1 font-medium">+{formatAmount(totals.interestEarned, "USD")} interest earned</span>
                )}
                <span className="rounded-full bg-white/[0.06] text-muted-foreground px-3 py-1">{totals.activePlans} active plan{totals.activePlans === 1 ? "" : "s"}</span>
              </div>
            </div>
          </section>

          {settings.enabled ? (
            <Link href="/savings/new"
              className="flex items-center justify-center gap-2 rounded-full bg-[linear-gradient(135deg,#f8cd74,#eaa935)] py-4 text-[15px] font-semibold text-[#1d180d] shadow-[0_10px_28px_-12px_rgba(243,185,71,0.75)] active:scale-[0.99]">
              <Plus size={18} weight="bold" /> New savings plan
            </Link>
          ) : (
            <div className={cn(surface, "p-5 text-[13.5px] text-muted-foreground")}>
              {data.usdAccounting ? "HiveSave isn't open for new plans yet." : "HiveSave opens once your account has moved to USD."}
              {active.length > 0 && " Your existing plans keep working, and you can take money out at any time."}
            </div>
          )}

          <section>
            <SectionHeader title="Your plans" />
            {active.length === 0 ? (
              <div className={cn(surface, "px-6 py-12 text-center")}>
                <div className="mx-auto mb-4 w-fit"><IconChip icon={PiggyBank} tone="plain" size={56} /></div>
                <div className="text-[15px] font-medium">No savings plans yet</div>
                <div className="text-[13px] text-muted-foreground mt-1.5">Start with any amount. Add money yourself or let auto-save do it.</div>
              </div>
            ) : (
              <div className="flex flex-col gap-4">{active.map((p) => <PlanCard key={p.id} plan={p} hidden={hidden} />)}</div>
            )}
          </section>

          {past.length > 0 && (
            <section>
              <button onClick={() => setShowPast(!showPast)} className="flex items-center gap-2 px-1 text-[14px] font-medium text-muted-foreground hover:text-foreground">
                Past plans ({past.length}) <CaretDown size={14} className={cn("transition-transform", showPast && "rotate-180")} />
              </button>
              {showPast && <div className="flex flex-col gap-4 mt-4">{past.map((p) => <PlanCard key={p.id} plan={p} hidden={hidden} />)}</div>}
            </section>
          )}
        </div>

        {/* How it works, with the real current terms */}
        <aside className="flex flex-col gap-4 min-w-0">
          <SectionHeader title="Two ways to save" />
          <div className={cn(surface, "p-6 flex gap-4")}>
            <IconChip icon={PiggyBank} tone="plain" size={46} />
            <div>
              <div className="text-[15px] font-semibold">Flex · {settings.flexibleApr}% p.a.</div>
              <p className="text-[13px] text-muted-foreground mt-1 leading-relaxed">Add or take out money any time. The rate can change; we'll always show the current one.</p>
            </div>
          </div>
          <div className={cn(surface, "p-6 flex gap-4")}>
            <IconChip icon={Lock} tone="gold" size={46} />
            <div>
              <div className="text-[15px] font-semibold">Lock · {settings.lockedApr}% p.a.</div>
              <p className="text-[13px] text-muted-foreground mt-1 leading-relaxed">
                Lock for {settings.minLockDays} to {settings.maxLockDays} days at a fixed rate. Paid to your main balance on the end date.
                {Number(settings.earlyBreakPenaltyPct) > 0 && ` Breaking early keeps ${settings.earlyBreakPenaltyPct}% of the balance.`}
              </p>
            </div>
          </div>
          <p className="text-[12px] text-muted-foreground px-1 leading-relaxed">
            Interest is added daily. Auto-save moves a set amount from your main balance daily, weekly or monthly; if your balance is short that day, it's skipped.
          </p>
        </aside>
      </div>
    </div>
  );
}

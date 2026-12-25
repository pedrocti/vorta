import { useState } from "react";
import { Link, useParams } from "wouter";
import { format, addDays } from "date-fns";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft, Plus, ArrowLineUp, LockKeyOpen, ArrowsClockwise, CircleNotch,
  ArrowLineDown, Percent, Warning, XCircle,
} from "@phosphor-icons/react";
import {
  useGetSavingsPlan, useGetDashboardSummary, useDepositToSavingsPlan, useWithdrawFromSavingsPlan,
  useBreakSavingsLock, useCloseSavingsPlan, useUpdateSavingsAutosave,
  getGetSavingsPlanQueryKey, getGetSavingsQueryKey, getGetDashboardSummaryQueryKey,
} from "@workspace/api-client-react";
import type { SavingsEntry } from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { surface, IconChip, Amount, EyeToggle, useHiddenBalance, SectionHeader, ActionRow, type Action } from "@/components/home/HomeParts";
import { KindBadge, ProgressBar, progressOf, describeAutosave, FREQUENCY_LABEL } from "@/components/savings/SavingsParts";
import { formatAmount } from "@/lib/money";
import { cn } from "@/lib/utils";

const money = /^\d{1,10}(\.\d{1,2})?$/;
const errorText = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);
type Mode = null | "deposit" | "withdraw" | "break" | "autosave" | "close";

const ENTRY: Record<string, { label: string; icon: typeof Plus; tone: "success" | "muted"; sign: "+" | "-" | "" }> = {
  DEPOSIT: { label: "Added", icon: ArrowLineDown, tone: "success", sign: "+" },
  AUTO_DEPOSIT: { label: "Auto-save", icon: ArrowsClockwise, tone: "success", sign: "+" },
  AUTO_SKIPPED: { label: "Auto-save skipped", icon: Warning, tone: "muted", sign: "" },
  INTEREST: { label: "Interest", icon: Percent, tone: "success", sign: "+" },
  WITHDRAWAL: { label: "To main balance", icon: ArrowLineUp, tone: "muted", sign: "-" },
  PENALTY: { label: "Early break penalty", icon: XCircle, tone: "muted", sign: "-" },
};

const inputCls = "h-12 w-full rounded-2xl bg-[hsl(220_9%_13%)] ring-1 ring-inset ring-white/[0.07] px-4 text-[15px] text-foreground placeholder:text-muted-foreground/70 focus:outline-none focus:ring-primary/60";
const goldBtn = "flex w-full items-center justify-center gap-2 rounded-full bg-[linear-gradient(135deg,#f8cd74,#eaa935)] py-3.5 text-[15px] font-semibold text-[#1d180d] disabled:opacity-60";

function EntryRow({ e }: { e: SavingsEntry }) {
  const c = ENTRY[e.type] ?? ENTRY.DEPOSIT!;
  return (
    <div className="flex items-center gap-4 py-3.5">
      <IconChip icon={c.icon} tone={c.tone} size={40} />
      <div className="min-w-0 flex-1">
        <div className="text-[14px] font-medium">{c.label}</div>
        <div className="text-[12px] text-muted-foreground truncate">{format(new Date(e.createdAt), "d MMM yyyy, HH:mm")}{e.note ? ` · ${e.note}` : ""}</div>
      </div>
      <div className={cn("text-[14.5px] font-semibold tabular-nums", c.tone === "success" ? "text-success" : "text-foreground")}>
        {e.type === "AUTO_SKIPPED" ? "—" : `${c.sign}${formatAmount(e.amount, "USD")}`}
      </div>
    </div>
  );
}

export default function SavingsPlanDetail() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const { data: plan, isLoading } = useGetSavingsPlan(id!, { query: { queryKey: getGetSavingsPlanQueryKey(id!) } });
  const { data: summary } = useGetDashboardSummary();
  const [hidden, toggleHidden] = useHiddenBalance();
  const [mode, setMode] = useState<Mode>(null);
  const [amount, setAmount] = useState("");
  const [autoAmount, setAutoAmount] = useState("");
  const [freq, setFreq] = useState<"DAILY" | "WEEKLY" | "MONTHLY">("WEEKLY");
  const [autoMonths, setAutoMonths] = useState<number | null>(null);

  const depositMut = useDepositToSavingsPlan();
  const withdrawMut = useWithdrawFromSavingsPlan();
  const breakMut = useBreakSavingsLock();
  const closeMut = useCloseSavingsPlan();
  const autoMut = useUpdateSavingsAutosave();

  if (isLoading || !plan) {
    return <div className="mx-auto max-w-[1160px] space-y-8"><Skeleton className="h-8 w-48" /><Skeleton className="h-[220px] w-full rounded-[26px]" /></div>;
  }

  const active = plan.status === "ACTIVE";
  const progress = progressOf(plan);
  const auto = describeAutosave(plan);
  const mainBalance = summary?.overview?.balance ?? "0";

  const done = (message: string) => {
    qc.invalidateQueries({ queryKey: getGetSavingsPlanQueryKey(plan.id) });
    qc.invalidateQueries({ queryKey: getGetSavingsQueryKey() });
    qc.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
    toast.success(message);
    setMode(null);
    setAmount("");
  };
  const open = (m: Mode) => {
    setAmount("");
    if (m === "autosave") {
      setAutoAmount(plan.autosave.amount ?? "");
      setFreq((plan.autosave.frequency as typeof freq) ?? "WEEKLY");
      setAutoMonths(null);
    }
    setMode(m);
  };

  const actions: Action[] = !active ? [] : plan.kind === "FLEX"
    ? [
        { label: "Add money", icon: Plus, onClick: () => open("deposit") },
        { label: "Withdraw", icon: ArrowLineUp, onClick: () => open("withdraw") },
        { label: "Auto-save", icon: ArrowsClockwise, onClick: () => open("autosave") },
        { label: "Close", icon: XCircle, onClick: () => open("close") },
      ]
    : [
        { label: "Add money", icon: Plus, onClick: () => open("deposit") },
        { label: "Auto-save", icon: ArrowsClockwise, onClick: () => open("autosave") },
        { label: "Break lock", icon: LockKeyOpen, onClick: () => open("break") },
      ];

  return (
    <div className="page-enter mx-auto w-full max-w-[1160px] flex flex-col gap-8">
      <header className="grid grid-cols-[40px_1fr_40px] items-center">
        <Link href="/savings" aria-label="Back to HiveSave" className="w-10 h-10 -ml-2 flex items-center justify-center hover:text-primary"><ArrowLeft size={24} /></Link>
        <div className="text-center min-w-0">
          <h1 className="text-[19px] font-semibold tracking-[-0.02em] truncate">{plan.name}</h1>
          <div className="mt-1 flex justify-center"><KindBadge kind={plan.kind} /></div>
        </div>
        <span />
      </header>

      <div className="grid gap-y-8 lg:grid-cols-[minmax(0,1fr)_420px] lg:gap-x-12">
        <div className="flex flex-col gap-8 min-w-0">
          <section className={cn(surface, "relative overflow-hidden px-6 py-7 sm:px-8")}>
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-2 text-[14.5px] text-muted-foreground">Saved <EyeToggle hidden={hidden} onToggle={toggleHidden} /></div>
              <div className="text-foreground whitespace-nowrap"><Amount value={plan.balance} currency="USD" hidden={hidden} size="hero" /></div>
              {progress !== null && (
                <div className="flex flex-col gap-2 max-w-md">
                  <ProgressBar value={progress} />
                  <div className="text-[12.5px] text-muted-foreground">{Math.floor(progress)}% of {formatAmount(plan.targetAmount, "USD")}</div>
                </div>
              )}
            </div>
            <div className="mt-6 grid grid-cols-3 gap-3 border-t border-white/[0.06] pt-5 text-[12.5px]">
              <div><div className="text-muted-foreground">Rate</div><div className="text-[15px] font-semibold mt-1">{plan.apr}% p.a.</div></div>
              <div><div className="text-muted-foreground">Interest earned</div><div className="text-[15px] font-semibold mt-1 text-success tabular-nums">{hidden ? "••••" : formatAmount(plan.interestEarned, "USD")}</div></div>
              <div>
                <div className="text-muted-foreground">{plan.kind === "LOCK" ? "Unlocks" : "Access"}</div>
                <div className="text-[15px] font-semibold mt-1">{plan.kind === "LOCK" && plan.maturesAt ? format(new Date(plan.maturesAt), "d MMM yyyy") : "Any time"}</div>
              </div>
            </div>
          </section>

          {active ? (
            <ActionRow actions={actions} size={54} />
          ) : (
            <div className={cn(surface, "p-5 text-[13.5px] text-muted-foreground")}>
              {plan.status === "MATURED" ? "This lock reached its end date and was paid to your main balance."
                : plan.status === "BROKEN" ? "This lock was ended early and paid to your main balance."
                : "This plan is closed."}
            </div>
          )}

          {active && (
            <section className={cn(surface, "p-5 flex items-center gap-4")}>
              <IconChip icon={ArrowsClockwise} tone={auto ? "gold" : "muted"} size={44} />
              <div className="min-w-0 flex-1">
                <div className="text-[14.5px] font-medium">{auto ? `Auto-save ${auto}` : "Auto-save is off"}</div>
                <div className="text-[12.5px] text-muted-foreground mt-0.5">
                  {auto && plan.autosave.nextAt ? `Next on ${format(new Date(plan.autosave.nextAt), "d MMM, HH:mm")}` : "Save automatically from your main balance."}
                  {auto && plan.autosave.endsAt ? ` · until ${format(new Date(plan.autosave.endsAt), "d MMM yyyy")}` : ""}
                </div>
              </div>
              <button onClick={() => open("autosave")} className="text-[13.5px] font-medium text-primary">{auto ? "Change" : "Set up"}</button>
            </section>
          )}
        </div>

        <section className="min-w-0">
          <SectionHeader title="History" />
          {plan.entries.length === 0 ? (
            <div className={cn(surface, "px-6 py-12 text-center text-[13px] text-muted-foreground")}>Nothing here yet. Add money to start.</div>
          ) : (
            <div className={cn(surface, "px-5 sm:px-6 py-1 divide-y divide-white/[0.05]")}>
              {plan.entries.map((e) => <EntryRow key={e.id} e={e} />)}
            </div>
          )}
        </section>
      </div>

      {/* Add money / withdraw */}
      <Dialog open={mode === "deposit" || mode === "withdraw"} onOpenChange={(o) => !o && setMode(null)}>
        <DialogContent className="rounded-[26px] max-w-md">
          <DialogHeader>
            <DialogTitle>{mode === "deposit" ? `Add money to ${plan.name}` : `Withdraw from ${plan.name}`}</DialogTitle>
            <DialogDescription>
              {mode === "deposit" ? `From your main balance (${formatAmount(mainBalance, "USD")} available).` : `To your main balance. This plan holds ${formatAmount(plan.balance, "USD")}.`}
            </DialogDescription>
          </DialogHeader>
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
            <input autoFocus inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))} placeholder="0.00" className={cn(inputCls, "pl-8 text-[20px] h-14 tabular-nums")} />
          </div>
          {mode === "withdraw" && (
            <button type="button" className="text-[13px] text-primary self-start" onClick={() => setAmount(String(Number(plan.balance).toFixed(2)))}>Withdraw all</button>
          )}
          <button className={goldBtn} disabled={!money.test(amount) || depositMut.isPending || withdrawMut.isPending}
            onClick={() => {
              const opts = { onError: (err: unknown) => toast.error(errorText(err, "That didn't go through")) };
              if (mode === "deposit") depositMut.mutate({ id: plan.id, data: { amount } }, { ...opts, onSuccess: () => done(`${formatAmount(amount, "USD")} added`) });
              else withdrawMut.mutate({ id: plan.id, data: { amount } }, { ...opts, onSuccess: () => done(`${formatAmount(amount, "USD")} moved to your main balance`) });
            }}>
            {(depositMut.isPending || withdrawMut.isPending) && <CircleNotch size={18} className="animate-spin" />}
            {mode === "deposit" ? "Add money" : "Withdraw"}
          </button>
        </DialogContent>
      </Dialog>

      {/* Break lock */}
      <Dialog open={mode === "break"} onOpenChange={(o) => !o && setMode(null)}>
        <DialogContent className="rounded-[26px] max-w-md">
          <DialogHeader>
            <DialogTitle>Break this lock early?</DialogTitle>
            <DialogDescription>It unlocks on {plan.maturesAt ? format(new Date(plan.maturesAt), "d MMMM yyyy") : "its end date"}. Ending it now keeps {plan.penaltyPct}% of the balance.</DialogDescription>
          </DialogHeader>
          {plan.breakQuote && (
            <div className="rounded-2xl bg-white/[0.04] p-4 text-[14px] flex flex-col gap-2.5">
              <div className="flex justify-between"><span className="text-muted-foreground">Balance</span><span className="tabular-nums">{formatAmount(plan.balance, "USD")}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Penalty ({plan.penaltyPct}%)</span><span className="tabular-nums text-destructive">-{formatAmount(plan.breakQuote.penalty, "USD")}</span></div>
              <div className="flex justify-between border-t border-white/[0.08] pt-2.5 font-semibold"><span>You receive</span><span className="tabular-nums">{formatAmount(plan.breakQuote.payout, "USD")}</span></div>
            </div>
          )}
          <button className={cn(goldBtn, "bg-none bg-destructive text-white")} disabled={breakMut.isPending}
            onClick={() => breakMut.mutate({ id: plan.id, data: { expectedPenalty: plan.breakQuote?.penalty } }, {
              onSuccess: () => done("Lock ended. Money is in your main balance."),
              onError: (err) => { toast.error(errorText(err, "Couldn't break the lock")); qc.invalidateQueries({ queryKey: getGetSavingsPlanQueryKey(plan.id) }); },
            })}>
            {breakMut.isPending && <CircleNotch size={18} className="animate-spin" />} Break lock and receive {plan.breakQuote ? formatAmount(plan.breakQuote.payout, "USD") : ""}
          </button>
          <button className="text-[14px] text-muted-foreground" onClick={() => setMode(null)}>Keep it locked</button>
        </DialogContent>
      </Dialog>

      {/* Close flex */}
      <Dialog open={mode === "close"} onOpenChange={(o) => !o && setMode(null)}>
        <DialogContent className="rounded-[26px] max-w-md">
          <DialogHeader>
            <DialogTitle>Close {plan.name}?</DialogTitle>
            <DialogDescription>{Number(plan.balance) > 0 ? `${formatAmount(plan.balance, "USD")} goes back to your main balance and the plan closes.` : "The plan closes."}</DialogDescription>
          </DialogHeader>
          <button className={goldBtn} disabled={closeMut.isPending}
            onClick={() => closeMut.mutate({ id: plan.id }, { onSuccess: () => done("Plan closed"), onError: (err) => toast.error(errorText(err, "Couldn't close the plan")) })}>
            {closeMut.isPending && <CircleNotch size={18} className="animate-spin" />} Close plan
          </button>
        </DialogContent>
      </Dialog>

      {/* Auto-save */}
      <Dialog open={mode === "autosave"} onOpenChange={(o) => !o && setMode(null)}>
        <DialogContent className="rounded-[26px] max-w-md">
          <DialogHeader>
            <DialogTitle>Auto-save</DialogTitle>
            <DialogDescription>Moves money from your main balance on a schedule. If your balance is short that day, it's skipped.</DialogDescription>
          </DialogHeader>
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
            <input inputMode="decimal" value={autoAmount} onChange={(e) => setAutoAmount(e.target.value.replace(/[^\d.]/g, ""))} placeholder="Amount each time" className={cn(inputCls, "pl-8")} />
          </div>
          <div className="grid grid-cols-3 gap-2 rounded-2xl bg-[hsl(220_9%_13%)] p-1 ring-1 ring-inset ring-white/[0.07]">
            {(["DAILY", "WEEKLY", "MONTHLY"] as const).map((f) => (
              <button key={f} type="button" onClick={() => setFreq(f)}
                className={cn("rounded-xl py-2.5 text-[13.5px] font-medium", freq === f ? "bg-primary text-[#1d180d]" : "text-muted-foreground")}>
                {f === "DAILY" ? "Daily" : f === "WEEKLY" ? "Weekly" : "Monthly"}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {[{ m: 1, l: "1 month" }, { m: 3, l: "3 months" }, { m: 6, l: "6 months" }, { m: 12, l: "1 year" }, { m: null, l: plan.kind === "LOCK" ? "Until the lock ends" : "Until I stop" }].map((o) => (
              <button key={o.l} type="button" onClick={() => setAutoMonths(o.m)}
                className={cn("rounded-full px-3.5 py-1.5 text-[13px] ring-1 ring-inset", autoMonths === o.m ? "bg-primary/14 ring-primary/60" : "ring-white/[0.08] text-muted-foreground")}>{o.l}</button>
            ))}
          </div>
          {money.test(autoAmount) && (
            <p className="text-[13px] text-muted-foreground">{formatAmount(autoAmount, "USD")} {FREQUENCY_LABEL[freq]}, starting {freq === "DAILY" ? "tomorrow" : freq === "WEEKLY" ? "in a week" : "in a month"}.</p>
          )}
          <button className={goldBtn} disabled={!money.test(autoAmount) || Number(autoAmount) < 1 || autoMut.isPending}
            onClick={() => autoMut.mutate({ id: plan.id, data: { amount: autoAmount, frequency: freq, endsAt: autoMonths ? addDays(new Date(), autoMonths * 30).toISOString() : null } }, {
              onSuccess: () => done("Auto-save set"), onError: (err) => toast.error(errorText(err, "Couldn't set auto-save")),
            })}>
            {autoMut.isPending && <CircleNotch size={18} className="animate-spin" />} Save auto-save
          </button>
          {plan.autosave.active && (
            <button className="text-[14px] text-muted-foreground" disabled={autoMut.isPending}
              onClick={() => autoMut.mutate({ id: plan.id, data: { active: false } }, { onSuccess: () => done("Auto-save stopped"), onError: (err) => toast.error(errorText(err, "Couldn't stop auto-save")) })}>
              Stop auto-save
            </button>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}


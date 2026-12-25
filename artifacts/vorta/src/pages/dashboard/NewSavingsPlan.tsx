import { useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import { addDays, format } from "date-fns";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Lock, PiggyBank, Check, CircleNotch } from "@phosphor-icons/react";
import {
  useGetSavings, useGetDashboardSummary, useCreateSavingsPlan,
  getGetSavingsQueryKey, getGetDashboardSummaryQueryKey,
} from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { surface, IconChip } from "@/components/home/HomeParts";
import { FREQUENCY_LABEL } from "@/components/savings/SavingsParts";
import { formatAmount } from "@/lib/money";
import { cn } from "@/lib/utils";

const NAME_IDEAS = ["Emergency fund", "Rent", "Travel", "School fees", "New phone", "Business"];
const LOCK_PRESETS = [30, 90, 180, 365];
const DURATIONS = [
  { id: "1m", label: "1 month", days: 30 },
  { id: "3m", label: "3 months", days: 91 },
  { id: "6m", label: "6 months", days: 182 },
  { id: "1y", label: "1 year", days: 365 },
  { id: "open", label: "Until I stop", days: null },
] as const;
type Freq = "DAILY" | "WEEKLY" | "MONTHLY";

const money = /^\d{1,10}(\.\d{1,2})?$/;
const errorText = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-2">
      <span className="text-[13.5px] font-medium text-foreground">{label}</span>
      {children}
      {hint && <span className="text-[12px] text-muted-foreground">{hint}</span>}
    </div>
  );
}
const inputCls = "h-12 w-full rounded-2xl bg-[hsl(220_9%_13%)] ring-1 ring-inset ring-white/[0.07] px-4 text-[15px] text-foreground placeholder:text-muted-foreground/70 focus:outline-none focus:ring-primary/60";

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick}
      className={cn("rounded-full px-4 py-2 text-[13px] font-medium transition-colors ring-1 ring-inset",
        active ? "bg-primary/14 text-foreground ring-primary/60" : "bg-transparent text-muted-foreground ring-white/[0.08] hover:text-foreground")}>
      {children}
    </button>
  );
}

function UsdInput({ value, onChange, placeholder, label }: { value: string; onChange: (v: string) => void; placeholder: string; label: string }) {
  return (
    <div className="relative">
      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground text-[15px]">$</span>
      <input inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, ""))}
        placeholder={placeholder} aria-label={label} className={cn(inputCls, "pl-8 tabular-nums")} />
    </div>
  );
}

export default function NewSavingsPlan() {
  const [, setLocation] = useLocation();
  const qc = useQueryClient();
  const { data } = useGetSavings();
  const { data: summary } = useGetDashboardSummary();
  const createMut = useCreateSavingsPlan();

  const [kind, setKind] = useState<"FLEX" | "LOCK">("FLEX");
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [lockDays, setLockDays] = useState<number>(90);
  const [initial, setInitial] = useState("");
  const [autoOn, setAutoOn] = useState(false);
  const [autoAmount, setAutoAmount] = useState("");
  const [freq, setFreq] = useState<Freq>("WEEKLY");
  const [duration, setDuration] = useState<(typeof DURATIONS)[number]["id"]>("open");

  const settings = data?.settings;
  const mainBalance = summary?.overview?.balance ?? "0";
  const apr = settings ? (kind === "LOCK" ? settings.lockedApr : settings.flexibleApr) : "0";
  const presets = settings ? LOCK_PRESETS.filter((d) => d >= settings.minLockDays && d <= settings.maxLockDays) : [];
  const maturity = addDays(new Date(), lockDays);

  const errors = useMemo(() => {
    const e: string[] = [];
    if (!name.trim()) e.push("Name the plan");
    if (target && !money.test(target)) e.push("Target must be an amount like 500 or 500.50");
    if (initial && (!money.test(initial) || parseFloat(initial) < 1)) e.push("First deposit must be at least $1");
    if (initial && parseFloat(initial) > parseFloat(mainBalance)) e.push(`Your main balance is ${formatAmount(mainBalance, "USD")}`);
    if (kind === "LOCK" && settings && (lockDays < settings.minLockDays || lockDays > settings.maxLockDays)) e.push(`Lock for ${settings.minLockDays} to ${settings.maxLockDays} days`);
    if (autoOn && (!money.test(autoAmount) || parseFloat(autoAmount) < 1)) e.push("Auto-save amount must be at least $1");
    return e;
  }, [name, target, initial, mainBalance, kind, lockDays, settings, autoOn, autoAmount]);

  // Rough guide only: simple interest on the first deposit over the lock.
  const estimate = kind === "LOCK" && initial && money.test(initial)
    ? (parseFloat(initial) * Number(apr) / 100 * lockDays / 365).toFixed(2)
    : null;

  if (!data || !settings) return <div className="mx-auto max-w-2xl space-y-6"><Skeleton className="h-8 w-48" /><Skeleton className="h-64 w-full rounded-[26px]" /></div>;
  if (!settings.enabled) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <Link href="/savings" className="inline-flex items-center gap-2 text-muted-foreground"><ArrowLeft size={20} /> HiveSave</Link>
        <div className={cn(surface, "p-6 text-[14px] text-muted-foreground")}>
          {data.usdAccounting ? "HiveSave isn't open for new plans yet." : "HiveSave opens once your account has moved to USD."}
        </div>
      </div>
    );
  }

  const submit = () => {
    if (errors.length) { toast.error(errors[0]); return; }
    const days = DURATIONS.find((d) => d.id === duration)?.days ?? null;
    createMut.mutate({
      data: {
        name: name.trim(),
        kind,
        targetAmount: target || null,
        lockDays: kind === "LOCK" ? lockDays : null,
        initialDeposit: initial || null,
        autosave: autoOn ? { amount: autoAmount, frequency: freq, endsAt: days ? addDays(new Date(), days).toISOString() : null } : null,
      },
    }, {
      onSuccess: (plan) => {
        qc.invalidateQueries({ queryKey: getGetSavingsQueryKey() });
        qc.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
        toast.success(`${plan.name} created`);
        setLocation(`/savings/${plan.id}`);
      },
      onError: (err) => toast.error(errorText(err, "Couldn't create the plan")),
    });
  };

  return (
    <div className="page-enter mx-auto w-full max-w-2xl flex flex-col gap-8 pb-4">
      <header className="grid grid-cols-[40px_1fr_40px] items-center">
        <Link href="/savings" aria-label="Back" className="w-10 h-10 -ml-2 flex items-center justify-center hover:text-primary"><ArrowLeft size={24} /></Link>
        <h1 className="text-center text-[19px] font-semibold tracking-[-0.02em]">New savings plan</h1>
        <span />
      </header>

      {/* Type */}
      <section className="grid grid-cols-2 gap-3">
        {([
          { id: "FLEX", icon: PiggyBank, title: "Flex", lines: [`${settings.flexibleApr}% p.a.`, "Withdraw any time"] },
          { id: "LOCK", icon: Lock, title: "Lock", lines: [`${settings.lockedApr}% p.a. fixed`, Number(settings.earlyBreakPenaltyPct) > 0 ? `${settings.earlyBreakPenaltyPct}% kept if broken early` : "Paid out on the end date"] },
        ] as const).map((o) => (
          <button key={o.id} type="button" onClick={() => setKind(o.id)}
            className={cn(surface, "relative text-left p-5 flex flex-col gap-3 transition-shadow", kind === o.id ? "ring-2 ring-primary/70" : "hover:ring-white/[0.1]")}>
            {kind === o.id && <span className="absolute top-4 right-4 w-6 h-6 rounded-full bg-primary text-[#1d180d] flex items-center justify-center"><Check size={14} weight="bold" /></span>}
            <IconChip icon={o.icon} tone={kind === o.id ? "gold" : "plain"} size={44} />
            <div>
              <div className="text-[16px] font-semibold">{o.title}</div>
              {o.lines.map((l) => <div key={l} className="text-[12.5px] text-muted-foreground mt-0.5">{l}</div>)}
            </div>
          </button>
        ))}
      </section>

      <section className={cn(surface, "p-6 flex flex-col gap-6")}>
        <Field label="Name">
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="What are you saving for?" aria-label="Plan name" className={inputCls} />
          <div className="flex flex-wrap gap-2 pt-1">
            {NAME_IDEAS.map((n) => <Chip key={n} active={name === n} onClick={() => setName(n)}>{n}</Chip>)}
          </div>
        </Field>

        <Field label="Target (optional)" hint="We'll show your progress. Auto-save stops when you reach it.">
          <UsdInput value={target} onChange={setTarget} placeholder="e.g. 1,000" label="Target" />
        </Field>

        {kind === "LOCK" && (
          <Field label="Lock for" hint={`Unlocks ${format(maturity, "d MMMM yyyy")}. Money is paid to your main balance that day.`}>
            <div className="flex flex-wrap gap-2">
              {presets.map((d) => <Chip key={d} active={lockDays === d} onClick={() => setLockDays(d)}>{d} days</Chip>)}
            </div>
            <input inputMode="numeric" value={lockDays} onChange={(e) => setLockDays(Number(e.target.value.replace(/\D/g, "")) || 0)}
              className={cn(inputCls, "max-w-[160px]")} aria-label="Days" />
          </Field>
        )}

        <Field label="First deposit (optional)" hint={`Main balance: ${formatAmount(mainBalance, "USD")}`}>
          <UsdInput value={initial} onChange={setInitial} placeholder="e.g. 100" label="First deposit" />
        </Field>
      </section>

      {/* Auto-save */}
      <section className={cn(surface, "p-6 flex flex-col gap-6")}>
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-[15px] font-semibold">Auto-save</div>
            <div className="text-[12.5px] text-muted-foreground mt-0.5">Move money from your main balance on a schedule.</div>
          </div>
          <button type="button" role="switch" aria-checked={autoOn} onClick={() => setAutoOn(!autoOn)}
            className={cn("relative h-7 w-12 rounded-full transition-colors shrink-0", autoOn ? "bg-primary" : "bg-white/[0.12]")}>
            <span className={cn("absolute top-1 h-5 w-5 rounded-full bg-white transition-all", autoOn ? "left-6" : "left-1")} />
          </button>
        </div>
        {autoOn && (
          <>
            <Field label="Amount each time"><UsdInput value={autoAmount} onChange={setAutoAmount} placeholder="e.g. 20" label="Auto-save amount" /></Field>
            <Field label="How often">
              <div className="grid grid-cols-3 gap-2 rounded-2xl bg-[hsl(220_9%_13%)] p-1 ring-1 ring-inset ring-white/[0.07]">
                {(["DAILY", "WEEKLY", "MONTHLY"] as const).map((f) => (
                  <button key={f} type="button" onClick={() => setFreq(f)}
                    className={cn("rounded-xl py-2.5 text-[13.5px] font-medium transition-colors", freq === f ? "bg-primary text-[#1d180d]" : "text-muted-foreground hover:text-foreground")}>
                    {f === "DAILY" ? "Daily" : f === "WEEKLY" ? "Weekly" : "Monthly"}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="For how long" hint={kind === "LOCK" ? "Auto-save always stops when the lock ends." : undefined}>
              <div className="flex flex-wrap gap-2">
                {DURATIONS.map((d) => <Chip key={d.id} active={duration === d.id} onClick={() => setDuration(d.id)}>{d.id === "open" && kind === "LOCK" ? "Until the lock ends" : d.label}</Chip>)}
              </div>
            </Field>
          </>
        )}
      </section>

      {/* Summary */}
      <section className="rounded-[22px] bg-primary/[0.07] ring-1 ring-inset ring-primary/20 p-5 text-[13.5px] leading-relaxed text-foreground/90">
        <span className="font-semibold">{name.trim() || "Your plan"}</span>: {kind === "LOCK" ? `locked until ${format(maturity, "d MMM yyyy")} at ${apr}% a year` : `Flex at ${apr}% a year, withdraw any time`}.
        {initial && money.test(initial) && ` Starts with ${formatAmount(initial, "USD")} from your main balance.`}
        {autoOn && money.test(autoAmount) && ` Then ${formatAmount(autoAmount, "USD")} ${FREQUENCY_LABEL[freq]}.`}
        {estimate && Number(estimate) > 0 && ` About ${formatAmount(estimate, "USD")} interest on the first deposit by the end date.`}
        {kind === "LOCK" && Number(settings.earlyBreakPenaltyPct) > 0 && ` Breaking early keeps ${settings.earlyBreakPenaltyPct}% of the balance.`}
      </section>

      <button type="button" onClick={submit} disabled={createMut.isPending}
        className="flex items-center justify-center gap-2 rounded-full bg-[linear-gradient(135deg,#f8cd74,#eaa935)] py-4 text-[15px] font-semibold text-[#1d180d] shadow-[0_10px_28px_-12px_rgba(243,185,71,0.75)] disabled:opacity-60">
        {createMut.isPending && <CircleNotch size={18} className="animate-spin" />} Create plan
      </button>
    </div>
  );
}

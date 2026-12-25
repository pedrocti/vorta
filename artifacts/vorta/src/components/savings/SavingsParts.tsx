import { Link } from "wouter";
import { format } from "date-fns";
import { Lock, ArrowsClockwise, CaretRight, Target, PiggyBank } from "@phosphor-icons/react";
import type { SavingsPlan } from "@workspace/api-client-react";
import { formatAmount } from "@/lib/money";
import { surface, IconChip } from "@/components/home/HomeParts";
import { cn } from "@/lib/utils";

export const FREQUENCY_LABEL: Record<string, string> = { DAILY: "every day", WEEKLY: "every week", MONTHLY: "every month" };

export function describeAutosave(plan: Pick<SavingsPlan, "autosave">): string | null {
  const a = plan.autosave;
  if (!a.active || !a.amount || !a.frequency) return null;
  return `${formatAmount(a.amount, "USD")} ${FREQUENCY_LABEL[a.frequency] ?? ""}`;
}

export function KindBadge({ kind }: { kind: string }) {
  const lock = kind === "LOCK";
  return (
    <span className={cn(
      "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold tracking-wide",
      lock ? "bg-primary/12 text-primary" : "bg-white/[0.07] text-foreground/80",
    )}>
      {lock && <Lock size={12} weight="fill" />}
      {lock ? "LOCK" : "FLEX"}
    </span>
  );
}

// Share of the target reached, 0–100. Null when there is no target.
export function progressOf(plan: Pick<SavingsPlan, "balance" | "targetAmount">): number | null {
  if (!plan.targetAmount) return null;
  const pct = (parseFloat(plan.balance) / parseFloat(plan.targetAmount)) * 100;
  return Math.max(0, Math.min(100, pct));
}

export function ProgressBar({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cn("h-2 w-full rounded-full bg-white/[0.07] overflow-hidden", className)} role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-[linear-gradient(90deg,#e8a434,#fbd27a)]" style={{ width: `${value}%` }} />
    </div>
  );
}

export function PlanCard({ plan, hidden = false }: { plan: SavingsPlan; hidden?: boolean }) {
  const progress = progressOf(plan);
  const auto = describeAutosave(plan);
  const ended = plan.status !== "ACTIVE";
  const status = ended
    ? plan.status === "MATURED" ? "Matured and paid out" : plan.status === "BROKEN" ? "Ended early" : "Closed"
    : plan.kind === "LOCK" && plan.maturesAt
      ? `${plan.apr}% p.a. · unlocks ${format(new Date(plan.maturesAt), "d MMM yyyy")}`
      : `${plan.apr}% p.a. · withdraw any time`;
  return (
    <Link href={`/savings/${plan.id}`} className={cn(surface, "block p-5 sm:p-6 hover:ring-white/[0.09] transition-shadow", ended && "opacity-70")}>
      <div className="flex items-center gap-4">
        <IconChip icon={plan.kind === "LOCK" ? Lock : PiggyBank} tone={plan.kind === "LOCK" ? "gold" : "plain"} size={46} />
        <div className="min-w-0 flex-1">
          <div className="text-[15.5px] font-semibold text-foreground truncate">{plan.name}</div>
          <div className="mt-1 flex items-center gap-2 min-w-0">
            <KindBadge kind={plan.kind} />
            <span className="text-[12.5px] text-muted-foreground truncate">{status}</span>
          </div>
        </div>
        <CaretRight size={16} className="text-muted-foreground shrink-0" />
      </div>
      <div className="mt-5 flex items-end justify-between gap-3">
        <div className="text-[22px] font-bold tracking-[-0.02em] text-foreground tabular-nums">{hidden ? "••••" : formatAmount(plan.balance, "USD")}</div>
        {parseFloat(plan.interestEarned) > 0 && !hidden && (
          <div className="text-[12.5px] text-success tabular-nums pb-1">+{formatAmount(plan.interestEarned, "USD")} earned</div>
        )}
      </div>
      {(progress !== null || auto) && !ended && (
        <div className="mt-4 flex flex-col gap-2.5">
          {progress !== null && <ProgressBar value={progress} />}
          <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-[12px] text-muted-foreground">
            {progress !== null && <span className="inline-flex items-center gap-1"><Target size={13} /> {Math.floor(progress)}% of {formatAmount(plan.targetAmount, "USD")}</span>}
            {auto && <span className="inline-flex items-center gap-1"><ArrowsClockwise size={13} /> Auto-save {auto}</span>}
          </div>
        </div>
      )}
    </Link>
  );
}

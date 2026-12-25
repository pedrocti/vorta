import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

export const PL_CURRENCIES = ["USD", "USDT", "USDC", "BTC", "ETH", "EUR", "GBP"] as const;

export const PL_STATUS: Record<string, { label: string; tone: string }> = {
  ACTIVE: { label: "Awaiting payment", tone: "bg-primary/10 border-primary/30 text-primary" },
  SUBMITTED: { label: "Payment submitted", tone: "bg-warning/10 border-warning/30 text-warning" },
  CONFIRMED: { label: "Paid", tone: "bg-success/10 border-success/30 text-success" },
  CANCELLED: { label: "Cancelled", tone: "bg-muted border-border text-muted-foreground" },
  EXPIRED: { label: "Expired", tone: "bg-danger/10 border-danger/30 text-danger" },
};

export function PlStatusPill({ status, className }: { status: string; className?: string }) {
  const m = PL_STATUS[status] ?? { label: status, tone: "bg-muted border-border text-muted-foreground" };
  return (
    <span className={cn("inline-flex items-center text-[10px] uppercase tracking-[0.1em] px-2 py-0.5 rounded-full border font-medium whitespace-nowrap", m.tone, className)}>
      {m.label}
    </span>
  );
}

// Time left until `iso`, ticking every second. null once it has passed.
export function useCountdown(iso: string | undefined) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  if (!iso) return null;
  const ms = new Date(iso).getTime() - now;
  if (ms <= 0) return null;
  const s = Math.floor(ms / 1000);
  return { days: Math.floor(s / 86400), hours: Math.floor((s % 86400) / 3600), minutes: Math.floor((s % 3600) / 60), seconds: s % 60 };
}

export const DURATION_UNITS = [
  { value: "minutes", label: "Minutes", mult: 1 },
  { value: "hours", label: "Hours", mult: 60 },
  { value: "days", label: "Days", mult: 1440 },
  { value: "weeks", label: "Weeks", mult: 10080 },
] as const;
export type DurationUnit = (typeof DURATION_UNITS)[number]["value"];
export const toMinutes = (n: number, unit: DurationUnit) => Math.round(n * (DURATION_UNITS.find((u) => u.value === unit)?.mult ?? 1));

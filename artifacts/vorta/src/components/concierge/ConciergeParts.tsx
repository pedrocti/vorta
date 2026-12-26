import { useEffect, useState, type ReactNode } from "react";
import { Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import {
  Gift, AirplaneTilt, Ticket, Receipt, CaretLeft, ArrowRight, Check, PencilSimple,
  Plus, Minus, ShieldCheck, CircleNotch, type Icon,
} from "@phosphor-icons/react";
import { IconChip, surface } from "@/components/home/HomeParts";
import { cn } from "@/lib/utils";

// ---- services and statuses -------------------------------------------------

export type ServiceKey = "GIFT" | "FLIGHT" | "EVENT" | "BILL_PAYMENT";

export const SERVICES: Record<ServiceKey, { label: string; title: string; href: string; icon: Icon; line: string }> = {
  GIFT: { label: "Gift", title: "Send a gift", href: "/gift", icon: Gift, line: "We choose it, wrap it and deliver it with your note." },
  FLIGHT: { label: "Flight", title: "Book a flight", href: "/flight", icon: AirplaneTilt, line: "Tell us the trip. We find the fares and book it." },
  EVENT: { label: "Tickets", title: "Event tickets", href: "/tickets", icon: Ticket, line: "Concerts, games, shows. We get the seats you want." },
  BILL_PAYMENT: { label: "Bill", title: "Pay a bill", href: "/bills", icon: Receipt, line: "Electricity, internet, rent and more, paid for you." },
};

// Where a request is, in the four stages a user cares about.
export const STAGES = ["Request sent", "We review it", "You approve the price", "We arrange it", "Done"] as const;

export function stageOf(status: string): number {
  switch (status) {
    case "NEW":
    case "CLARIFYING": return 1;
    case "QUOTED": return 2;
    case "PAID_HOLDING":
    case "FULFILLING": return 3;
    case "COMPLETED": return 4;
    default: return 1;
  }
}

export const STATUS_LABEL: Record<string, string> = {
  NEW: "Sent", CLARIFYING: "Question for you", QUOTED: "Price ready", PAID_HOLDING: "Paid",
  FULFILLING: "In progress", COMPLETED: "Done", CANCELLED: "Cancelled",
};

// One plain sentence about what happens next, shown on the list and the request page.
export function nextLine(status: string, amount?: string | null): string {
  switch (status) {
    case "NEW": return "Our team is looking at your request. Replies and your price will appear here.";
    case "CLARIFYING": return "We asked you something. Reply in the conversation so we can price it.";
    case "QUOTED": return `Your price is ready${amount ? `: ${usd(amount)}` : ""}. Nothing is taken until you accept.`;
    case "PAID_HOLDING": return "Your payment is held safely. We're starting on it now.";
    case "FULFILLING": return "We're arranging it. Updates will appear in the conversation.";
    case "COMPLETED": return "All done. Thanks for using Vorta concierge.";
    case "CANCELLED": return "This request was cancelled. Any held money went back to your balance.";
    default: return "";
  }
}

export function usd(v: string | number | null | undefined): string {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
  if (!Number.isFinite(n)) return "";
  return n.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

export function StatusPill({ status }: { status: string }) {
  const tone =
    status === "COMPLETED" ? "bg-success/12 text-success" :
    status === "CANCELLED" ? "bg-danger/12 text-danger" :
    status === "QUOTED" || status === "CLARIFYING" ? "bg-primary/15 text-primary" :
    "bg-white/[0.06] text-muted-foreground";
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold tracking-[0.02em] shrink-0", tone)}>
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}

// A small four-segment bar for list rows.
export function MiniProgress({ status }: { status: string }) {
  const stage = stageOf(status);
  const cancelled = status === "CANCELLED";
  return (
    <div className="flex gap-1" aria-hidden="true">
      {[1, 2, 3, 4].map((i) => (
        <span key={i} className={cn("h-1 flex-1 rounded-full",
          cancelled ? "bg-white/[0.06]" : i <= stage ? "bg-primary" : "bg-white/[0.07]")} />
      ))}
    </div>
  );
}

// The full stage list on a request page.
export function RequestProgress({ status }: { status: string }) {
  const stage = stageOf(status);
  const done = status === "COMPLETED";
  return (
    <ol className="flex flex-col gap-0" aria-label="Progress">
      {STAGES.map((label, i) => {
        const complete = i < stage || done;
        const current = i === stage && !done;
        return (
          <li key={label} className="flex gap-3.5">
            <div className="flex flex-col items-center">
              <span className={cn("grid place-items-center w-7 h-7 rounded-full text-[12px] font-semibold shrink-0 transition-colors",
                complete ? "bg-primary text-primary-foreground" :
                current ? "ring-2 ring-primary text-primary bg-primary/10" :
                "bg-white/[0.05] text-muted-foreground")}>
                {complete ? <Check size={14} weight="bold" /> : i + 1}
              </span>
              {i < STAGES.length - 1 && <span className={cn("w-px flex-1 min-h-[18px]", complete ? "bg-primary/60" : "bg-white/[0.08]")} />}
            </div>
            <div className={cn("pb-4 pt-1", i === STAGES.length - 1 && "pb-0")}>
              <div className={cn("text-[14px]", current ? "font-semibold text-foreground" : complete ? "text-foreground/85" : "text-muted-foreground")}>
                {label}
              </div>
              {current && <div className="text-[12px] text-primary mt-0.5">You are here</div>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

// ---- saved drafts ----------------------------------------------------------

// Answers survive leaving the page or a refresh, until the request is sent.
export function useDraft<T extends object>(key: string, initial: T): [T, (patch: Partial<T>) => void, () => void] {
  const storageKey = `vorta:concierge:${key}`;
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = sessionStorage.getItem(storageKey);
      return raw ? { ...initial, ...(JSON.parse(raw) as Partial<T>) } : initial;
    } catch { return initial; }
  });
  useEffect(() => {
    try { sessionStorage.setItem(storageKey, JSON.stringify(value)); } catch { /* storage unavailable */ }
  }, [storageKey, value]);
  const patch = (p: Partial<T>) => setValue((v) => ({ ...v, ...p }));
  const clear = () => { try { sessionStorage.removeItem(storageKey); } catch { /* ignore */ } };
  return [value, patch, clear];
}

// ---- the step-by-step flow -------------------------------------------------

export interface WizardStep {
  id: string;
  title: string;
  sub?: string;
  // Returns what's missing, or null when the step is complete.
  check?: () => string | null;
  content: ReactNode;
}

export interface ReviewRow { label: string; value: string; step: number }

export function Wizard({ service, steps, review, onSubmit, submitting }: {
  service: ServiceKey;
  steps: WizardStep[];
  review: ReviewRow[];
  onSubmit: () => void;
  submitting: boolean;
}) {
  const meta = SERVICES[service];
  const total = steps.length + 1; // plus the review step
  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const onReview = index === steps.length;
  const step = steps[index];

  const go = (to: number) => {
    setDir(to > index ? 1 : -1);
    setError(null);
    setIndex(to);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const next = () => {
    const missing = step?.check?.() ?? null;
    if (missing) { setError(missing); return; }
    go(index + 1);
  };

  return (
    <div className="max-w-xl mx-auto page-enter">
      <div className="flex items-center gap-3 mb-5">
        {index === 0 ? (
          <Link href="/concierge" aria-label="Back to concierge"
            className="grid place-items-center w-10 h-10 -ml-1 rounded-full hover:bg-white/[0.05] text-foreground">
            <CaretLeft size={22} />
          </Link>
        ) : (
          <button type="button" onClick={() => go(index - 1)} aria-label="Previous step"
            className="grid place-items-center w-10 h-10 -ml-1 rounded-full hover:bg-white/[0.05] text-foreground">
            <CaretLeft size={22} />
          </button>
        )}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 text-[12.5px] text-muted-foreground">
            <meta.icon size={15} weight="duotone" className="text-primary" />
            {meta.title}
            <span aria-hidden="true">·</span>
            <span>Step {index + 1} of {total}</span>
          </div>
          <div className="flex gap-1 mt-2" role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={index + 1}>
            {Array.from({ length: total }, (_, i) => (
              <span key={i} className={cn("h-1 flex-1 rounded-full transition-colors duration-300", i <= index ? "bg-primary" : "bg-white/[0.08]")} />
            ))}
          </div>
        </div>
      </div>

      <AnimatePresence mode="wait" initial={false} custom={dir}>
        <motion.div
          key={index}
          custom={dir}
          initial={{ opacity: 0, x: dir * 28 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: dir * -28 }}
          transition={{ duration: 0.22, ease: "easeOut" }}
        >
          <h1 className="text-[24px] sm:text-[28px] font-bold tracking-[-0.03em] text-foreground">
            {onReview ? "Check and send" : step!.title}
          </h1>
          <p className="text-[14px] text-muted-foreground mt-1.5 mb-6">
            {onReview ? "Tap any line to change it. Nothing is charged when you send." : step!.sub}
          </p>

          {onReview ? (
            <div className={cn(surface, "p-2")}>
              {review.filter((r) => r.value).map((r, i) => (
                <button key={r.label} type="button" onClick={() => go(r.step)}
                  className={cn("w-full flex items-start gap-3 px-4 py-3.5 text-left rounded-[18px] hover:bg-white/[0.035] transition-colors",
                    i > 0 && "border-t border-white/[0.04] rounded-t-none")}>
                  <span className="w-[112px] shrink-0 text-[13px] text-muted-foreground">{r.label}</span>
                  <span className="flex-1 min-w-0 text-[14px] text-foreground whitespace-pre-wrap break-words">{r.value}</span>
                  <PencilSimple size={16} className="text-muted-foreground shrink-0 mt-0.5" />
                </button>
              ))}
            </div>
          ) : (
            <div className="flex flex-col gap-6">{step!.content}</div>
          )}
        </motion.div>
      </AnimatePresence>

      <div aria-live="polite" className="min-h-[24px] mt-4">
        {error && <p className="text-[13px] text-danger">{error}</p>}
      </div>

      <div className="flex gap-3 mt-2">
        {index > 0 && (
          <button type="button" onClick={() => go(index - 1)}
            className="h-12 px-5 rounded-full bg-white/[0.05] ring-1 ring-inset ring-white/[0.08] text-[15px] font-medium hover:bg-white/[0.08]">
            Back
          </button>
        )}
        {onReview ? (
          <button type="button" onClick={onSubmit} disabled={submitting}
            className="flex-1 h-12 rounded-full bg-primary text-primary-foreground text-[15px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-70">
            {submitting ? <><CircleNotch size={18} className="animate-spin" /> Sending</> : <>Send request <ArrowRight size={17} weight="bold" /></>}
          </button>
        ) : (
          <button type="button" onClick={next}
            className="flex-1 h-12 rounded-full bg-primary text-primary-foreground text-[15px] font-semibold inline-flex items-center justify-center gap-2">
            {index === steps.length - 1 ? "Review" : "Continue"} <ArrowRight size={17} weight="bold" />
          </button>
        )}
      </div>

      <p className="flex items-start gap-2 text-[12.5px] text-muted-foreground mt-5">
        <ShieldCheck size={17} weight="duotone" className="text-success shrink-0" />
        You pay nothing now. Our team sends you one clear price first, and money only leaves your balance when you accept it.
      </p>
    </div>
  );
}

// ---- inputs ----------------------------------------------------------------

export function Field({ label, hint, optional, children }: { label: string; hint?: string; optional?: boolean; children: ReactNode }) {
  return (
    <div>
      <div className="flex items-baseline justify-between mb-2">
        <label className="text-[13.5px] font-medium text-foreground">{label}</label>
        {optional && <span className="text-[12px] text-muted-foreground">Optional</span>}
      </div>
      {children}
      {hint && <p className="text-[12.5px] text-muted-foreground mt-2">{hint}</p>}
    </div>
  );
}

export function Tiles<T extends string>({ options, value, onChange, columns = 2, label }: {
  options: readonly { value: T; label: string; hint?: string; icon?: Icon }[];
  value: T | "";
  onChange: (v: T) => void;
  columns?: 2 | 3 | 4;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label}
      className={cn("grid gap-2.5", columns === 2 ? "grid-cols-2" : columns === 3 ? "grid-cols-3" : "grid-cols-2 sm:grid-cols-4")}>
      {options.map((o) => {
        const on = value === o.value;
        return (
          <motion.button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.value)}
            whileTap={{ scale: 0.97 }}
            className={cn("relative rounded-[18px] px-3.5 py-3.5 text-left transition-colors min-h-[64px]",
              on ? "bg-primary/12 ring-2 ring-primary" : "bg-white/[0.035] ring-1 ring-inset ring-white/[0.07] hover:bg-white/[0.06]")}>
            {o.icon && <o.icon size={20} weight="duotone" className={cn("mb-2", on ? "text-primary" : "text-foreground/75")} />}
            <div className={cn("text-[13.5px] font-medium leading-snug", on ? "text-foreground" : "text-foreground/90")}>{o.label}</div>
            {o.hint && <div className="text-[12px] text-muted-foreground mt-0.5 leading-snug">{o.hint}</div>}
            {on && <Check size={15} weight="bold" className="absolute top-3 right-3 text-primary" />}
          </motion.button>
        );
      })}
    </div>
  );
}

export function Counter({ label, sub, value, onChange, min = 0, max = 9 }: {
  label: string; sub?: string; value: number; onChange: (v: number) => void; min?: number; max?: number;
}) {
  return (
    <div className="flex items-center gap-4 py-3">
      <div className="flex-1">
        <div className="text-[14.5px] font-medium">{label}</div>
        {sub && <div className="text-[12.5px] text-muted-foreground">{sub}</div>}
      </div>
      <button type="button" onClick={() => onChange(Math.max(min, value - 1))} aria-label={`Fewer ${label.toLowerCase()}`}
        className="grid place-items-center w-10 h-10 rounded-full bg-white/[0.05] ring-1 ring-inset ring-white/[0.08] disabled:opacity-40" disabled={value <= min}>
        <Minus size={16} weight="bold" />
      </button>
      <span className="w-6 text-center text-[17px] font-semibold tabular-nums" aria-live="polite">{value}</span>
      <button type="button" onClick={() => onChange(Math.min(max, value + 1))} aria-label={`More ${label.toLowerCase()}`}
        className="grid place-items-center w-10 h-10 rounded-full bg-white/[0.05] ring-1 ring-inset ring-white/[0.08] disabled:opacity-40" disabled={value >= max}>
        <Plus size={16} weight="bold" />
      </button>
    </div>
  );
}

// Tappable starters that add a sentence opening to a text box, plus a length meter.
export function StoryBox({ value, onChange, starters, min, placeholder, label }: {
  value: string; onChange: (v: string) => void; starters: string[]; min: number; placeholder: string; label: string;
}) {
  const len = value.trim().length;
  const add = (s: string) => onChange((value.trim() ? `${value.trim()} ` : "") + s);
  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-3">
        {starters.map((s) => (
          <button key={s} type="button" onClick={() => add(s)}
            className="rounded-full px-3 py-1.5 text-[12.5px] bg-white/[0.05] ring-1 ring-inset ring-white/[0.08] hover:bg-white/[0.08] text-foreground/90">
            + {s.replace(/[.…]+$/, "")}
          </button>
        ))}
      </div>
      <textarea aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} rows={6} maxLength={2000} placeholder={placeholder}
        className="w-full rounded-[18px] bg-white/[0.035] ring-1 ring-inset ring-white/[0.08] focus:ring-2 focus:ring-primary outline-none px-4 py-3.5 text-[14.5px] leading-relaxed resize-none placeholder:text-muted-foreground/70" />
      <div className="flex items-center gap-2 mt-2">
        <div className="flex-1 h-1 rounded-full bg-white/[0.07] overflow-hidden">
          <div className={cn("h-full rounded-full transition-all", len >= min ? "bg-success" : "bg-primary")} style={{ width: `${Math.min(100, (len / min) * 100)}%` }} />
        </div>
        <span className={cn("text-[12px] tabular-nums", len >= min ? "text-success" : "text-muted-foreground")}>
          {len >= min ? "Enough to start" : `${min - len} more characters`}
        </span>
      </div>
    </div>
  );
}

export const inputClass =
  "w-full h-12 rounded-[16px] bg-white/[0.035] ring-1 ring-inset ring-white/[0.08] focus:ring-2 focus:ring-primary outline-none px-4 text-[15px] placeholder:text-muted-foreground/70";

export function ServiceCard({ k }: { k: ServiceKey }) {
  const s = SERVICES[k];
  return (
    <Link href={s.href} className={cn(surface, "group h-full p-4 sm:p-5 flex flex-col gap-3 sm:gap-4 hover:ring-primary/30 transition-all hover:-translate-y-0.5")}>
      <div className="flex items-center justify-between">
        <IconChip icon={s.icon} tone={k === "GIFT" ? "gold" : "plain"} size={42} />
        <ArrowRight size={18} className="text-muted-foreground group-hover:text-primary group-hover:translate-x-0.5 transition-all" />
      </div>
      <div>
        <div className="text-[15px] sm:text-[16px] font-semibold tracking-[-0.01em]">{s.title}</div>
        <div className="text-[12.5px] sm:text-[13px] text-muted-foreground mt-1 leading-snug">{s.line}</div>
      </div>
    </Link>
  );
}

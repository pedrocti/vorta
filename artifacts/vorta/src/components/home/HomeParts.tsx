import { useState, type ReactNode } from "react";
import { Link } from "wouter";
import { format } from "date-fns";
import {
  Eye, EyeOff, Send, Receipt, Smartphone, LayoutGrid, ArrowUp, ArrowDown, ArrowRight, ChevronRight,
  Wallet, Layers, ArrowDownToLine, ArrowUpFromLine, ArrowLeftRight, Gift, Plane, Ticket, Zap,
  RotateCcw, RefreshCw, Percent, Clock, Download, FileText,
} from "lucide-react";
import type { Transaction, DashboardOverview } from "@workspace/api-client-react";
import { splitAmount, formatAmount, CURRENCY_NAMES } from "@/lib/money";
import { openMoreMenu } from "@/components/layout/FloatingActionMenu";
import { cn } from "@/lib/utils";

/* ----------------------------------------------------------------------------
   Shared surfaces
---------------------------------------------------------------------------- */

export const surface =
  "rounded-[24px] border border-white/[0.06] bg-[linear-gradient(160deg,hsl(220_9%_13%),hsl(222_9%_9%))] shadow-[0_18px_40px_-24px_rgb(0_0_0/0.9)]";

export function SectionHeader({ title, href, action = "View All" }: { title: string; href?: string; action?: string }) {
  return (
    <div className="flex items-center justify-between px-1">
      <h2 className="text-[19px] font-semibold tracking-[-0.02em] text-foreground">{title}</h2>
      {href && (
        <Link href={href} className="inline-flex items-center gap-1.5 text-[14px] font-medium text-primary hover:opacity-80">
          {action} <ArrowRight className="w-4 h-4" strokeWidth={2} />
        </Link>
      )}
    </div>
  );
}

// The glowing gold line that sweeps across the balance cards.
function GoldSweep({ className }: { className?: string }) {
  return (
    <svg className={cn("pointer-events-none absolute", className)} viewBox="0 0 400 120" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="vh-sweep" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#f3b947" stopOpacity="0" />
          <stop offset="0.45" stopColor="#f3b947" stopOpacity="0.9" />
          <stop offset="1" stopColor="#ffd98c" stopOpacity="1" />
        </linearGradient>
        <filter id="vh-glow" x="-20%" y="-50%" width="140%" height="200%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
      </defs>
      <path d="M0 112 C 150 112, 230 104, 290 70 S 370 8, 400 2" fill="none" stroke="url(#vh-sweep)" strokeWidth="7" filter="url(#vh-glow)" opacity="0.55" />
      <path d="M0 112 C 150 112, 230 104, 290 70 S 370 8, 400 2" fill="none" stroke="url(#vh-sweep)" strokeWidth="2" />
    </svg>
  );
}

function Amount({ value, currency, hidden, size }: { value: string; currency: string; hidden: boolean; size: "hero" | "lg" }) {
  if (hidden) return <span className={cn("font-bold tracking-[-0.03em]", size === "hero" ? "text-[38px] sm:text-[44px]" : "text-[40px] sm:text-[48px]")}>••••••</span>;
  const a = splitAmount(value, currency);
  return (
    <span className={cn("font-bold tracking-[-0.035em] tabular-nums leading-none", size === "hero" ? "text-[36px] sm:text-[42px]" : "text-[40px] sm:text-[48px]")}>
      {a.negative && "-"}{a.symbol}{a.int}
      <span className={size === "hero" ? "text-[0.62em] font-semibold" : ""}>.{a.dec}</span>
      {a.suffix && <span className="text-[0.42em] font-semibold text-muted-foreground ml-1.5">{a.suffix.trim()}</span>}
    </span>
  );
}

function EyeToggle({ hidden, onToggle }: { hidden: boolean; onToggle: () => void }) {
  return (
    <button type="button" onClick={onToggle} aria-label={hidden ? "Show balance" : "Hide balance"}
      className="text-muted-foreground hover:text-foreground transition-colors">
      {hidden ? <EyeOff className="w-[18px] h-[18px]" /> : <Eye className="w-[18px] h-[18px]" />}
    </button>
  );
}

// Remembered per device, so a user who hides balances keeps them hidden.
export function useHiddenBalance(): [boolean, () => void] {
  const [hidden, setHidden] = useState(() => {
    try { return localStorage.getItem("vh-hide-balance") === "1"; } catch { return false; }
  });
  const toggle = () => setHidden((h) => {
    try { localStorage.setItem("vh-hide-balance", h ? "0" : "1"); } catch {}
    return !h;
  });
  return [hidden, toggle];
}

/* ----------------------------------------------------------------------------
   Home: total balance card with the honeycomb vault
---------------------------------------------------------------------------- */

export function BalanceCard({ overview, hidden, onToggle }: { overview: DashboardOverview; hidden: boolean; onToggle: () => void }) {
  const net = splitAmount(overview.month.net, overview.currency);
  // Until the USD migration, the headline figure is the main account only, so
  // it must not be called a total while other accounts hold money.
  const balanceLabel = overview.usdAccounting || overview.accounts.length === 1 ? "Total Balance" : "Main Balance";
  return (
    <section className={cn(surface, "relative overflow-hidden min-h-[214px] p-6 sm:p-7")} aria-label="Total balance">
      <img src="/hive-hero-vault.webp" alt="" aria-hidden="true"
        className="absolute inset-y-0 right-0 h-full w-[72%] object-cover object-right opacity-95 [mask-image:linear-gradient(90deg,transparent_0%,black_42%)]" />
      <img src="/hero-bee.webp" alt="" aria-hidden="true"
        className="absolute right-[22%] top-3 w-[84px] sm:w-[96px] -rotate-6 drop-shadow-[0_6px_14px_rgba(0,0,0,0.6)] hidden min-[380px]:block" />
      <GoldSweep className="left-0 right-0 bottom-0 h-[70px] w-full" />
      <div className="relative z-10 max-w-[62%] sm:max-w-[58%] space-y-3">
        <div className="flex items-center gap-2 text-[15px] text-muted-foreground">
          {balanceLabel} <EyeToggle hidden={hidden} onToggle={onToggle} />
        </div>
        <div className="text-foreground whitespace-nowrap"><Amount value={overview.balance} currency={overview.currency} hidden={hidden} size="hero" /></div>
        {!net.isZero && !hidden && (
          <div className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-medium",
            net.negative ? "bg-white/[0.06] text-muted-foreground" : "bg-success/15 text-success",
          )}>
            {net.negative ? <ArrowDown className="w-3.5 h-3.5" /> : <ArrowUp className="w-3.5 h-3.5" />}
            {formatAmount(overview.month.net, overview.currency, { sign: true })} this month
          </div>
        )}
        <PendingHeldLine overview={overview} hidden={hidden} />
      </div>
    </section>
  );
}

// Money that is on its way in (pending) or already taken out for something in
// progress (held). Never part of the spendable balance above.
export function PendingHeldLine({ overview, hidden }: { overview: DashboardOverview; hidden: boolean }) {
  const pendingCredit = !splitAmount(overview.pending.creditsAmount, overview.currency).isZero;
  const inReview = overview.pending.depositsInReview;
  const held = !splitAmount(overview.held.total, overview.currency).isZero;
  if (!pendingCredit && !inReview && !held) return null;
  const parts: ReactNode[] = [];
  if (pendingCredit) parts.push(<span key="p">{hidden ? "••••" : formatAmount(overview.pending.creditsAmount, overview.currency)} pending</span>);
  if (inReview) parts.push(<span key="r">{inReview} deposit{inReview > 1 ? "s" : ""} in review</span>);
  if (held) parts.push(<span key="h">{hidden ? "••••" : formatAmount(overview.held.total, overview.currency)} held</span>);
  return (
    <Link href="/accounts" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-muted-foreground hover:text-foreground">
      <Clock className="w-3.5 h-3.5 text-primary" />
      {parts.reduce<ReactNode[]>((acc, p, i) => (i ? [...acc, <span key={`d${i}`} aria-hidden>·</span>, p] : [p]), [])}
    </Link>
  );
}

/* ----------------------------------------------------------------------------
   Account screen: available balance card
---------------------------------------------------------------------------- */

export function AvailableBalanceCard({ value, currency, hidden, onToggle, children }: {
  value: string; currency: string; hidden: boolean; onToggle: () => void; children?: ReactNode;
}) {
  return (
    <section className="relative overflow-hidden rounded-[24px] px-2 pt-6 pb-10" aria-label="Available balance">
      <GoldSweep className="right-0 bottom-0 h-[130px] w-[70%]" />
      <div className="relative z-10 space-y-3">
        <div className="flex items-center gap-2 text-[16px] text-muted-foreground">
          Available Balance <EyeToggle hidden={hidden} onToggle={onToggle} />
        </div>
        <div className="text-foreground whitespace-nowrap"><Amount value={value} currency={currency} hidden={hidden} size="lg" /></div>
        {children}
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------------------
   Quick actions
---------------------------------------------------------------------------- */

type Action = { label: string; icon: React.ElementType; href?: string; onClick?: () => void };

export const HOME_ACTIONS: Action[] = [
  { label: "Transfer", icon: Send, href: "/transfers/new" },
  { label: "Pay Bills", icon: Receipt, href: "/bills" },
  { label: "Top Up", icon: Smartphone, href: "/deposit" },
  { label: "More", icon: LayoutGrid, onClick: openMoreMenu },
];

export const ACCOUNT_ACTIONS: Action[] = [
  { label: "Transfer", icon: Send, href: "/transfers/new" },
  { label: "Pay Bills", icon: Receipt, href: "/bills" },
  { label: "Top Up", icon: Download, href: "/deposit" },
  { label: "Statement", icon: FileText, href: "/transactions" },
];

export function QuickActions({ actions }: { actions: Action[] }) {
  return (
    <div className="grid grid-cols-4 gap-2.5 sm:gap-3">
      {actions.map((a, i) => {
        const primary = i === 0;
        const body = (
          <>
            <a.icon className="w-[22px] h-[22px]" strokeWidth={primary ? 2.1 : 1.7} />
            <span className="text-[13px] sm:text-[14px] font-medium leading-none">{a.label}</span>
          </>
        );
        const cls = cn(
          "h-[88px] w-full rounded-[20px] flex flex-col items-center justify-center gap-2.5 transition-transform active:scale-[0.97]",
          primary
            ? "bg-[linear-gradient(135deg,#f8cd74,#eaa935)] text-[#1d180d] shadow-[0_10px_28px_-10px_rgba(243,185,71,0.65)]"
            : "border border-white/[0.07] bg-[linear-gradient(160deg,hsl(220_9%_14%),hsl(222_9%_10%))] text-foreground hover:border-white/[0.14]",
        );
        return a.href
          ? <Link key={a.label} href={a.href} className={cls}>{body}</Link>
          : <button key={a.label} type="button" onClick={a.onClick} className={cls}>{body}</button>;
      })}
    </div>
  );
}

/* ----------------------------------------------------------------------------
   My accounts
---------------------------------------------------------------------------- */

export function accountName(currency: string, isPrimary: boolean) {
  if (isPrimary) return "Main Account";
  return `${currency} Account`;
}

export function AccountsList({ overview, hidden, username }: { overview: DashboardOverview; hidden: boolean; username?: string }) {
  return (
    <div className={cn(surface, "divide-y divide-white/[0.06] overflow-hidden")}>
      {overview.accounts.map((acc) => (
        <Link key={acc.walletId} href={`/accounts?currency=${acc.currency}`}
          className="flex items-center gap-3.5 px-5 py-4 hover:bg-white/[0.02] transition-colors">
          <div className="w-11 h-11 rounded-full bg-white/[0.05] flex items-center justify-center shrink-0">
            {acc.isPrimary
              ? <Wallet className="w-[20px] h-[20px] text-primary" strokeWidth={1.8} />
              : <Layers className="w-[20px] h-[20px] text-primary" strokeWidth={1.8} />}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-medium text-foreground truncate">{accountName(acc.currency, acc.isPrimary)}</div>
            <div className="text-[13px] text-muted-foreground truncate">
              {acc.isPrimary && username ? `@${username}` : CURRENCY_NAMES[acc.currency] ?? acc.currency}
            </div>
          </div>
          <div className="text-[15px] sm:text-[16px] font-semibold text-foreground tabular-nums whitespace-nowrap">
            {hidden ? "••••" : formatAmount(acc.balance, acc.currency)}
          </div>
          <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
        </Link>
      ))}
    </div>
  );
}

/* ----------------------------------------------------------------------------
   Promotion: a real Vorta product, never an invented return
---------------------------------------------------------------------------- */

export function PromoCard({ hasCard }: { hasCard: boolean }) {
  const copy = hasCard
    ? { eyebrow: "VORTA CONCIERGE", title: "Bills, travel, gifts", accent: "handled for you", cta: "Start a request", href: "/concierge" }
    : { eyebrow: "VORTA CARD", title: "Spend anywhere", accent: "Visa is accepted", cta: "Apply now", href: "/card" };
  return (
    <section className={cn(surface, "relative overflow-hidden p-6 min-h-[176px]")}>
      <div aria-hidden="true" className="absolute inset-0 opacity-[0.07] [background-image:url(&quot;data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='56' height='48' viewBox='0 0 56 48'><path d='M14 1 L42 1 L55 24 L42 47 L14 47 L1 24 Z' fill='none' stroke='%23f3b947' stroke-width='1.5'/></svg>&quot;)] [mask-image:linear-gradient(90deg,transparent_30%,black)]" />
      <img src="/hero-bee.webp" alt="" aria-hidden="true"
        className="absolute -right-3 bottom-0 w-[150px] sm:w-[170px] drop-shadow-[0_10px_24px_rgba(0,0,0,0.7)]" />
      <svg className="pointer-events-none absolute left-0 right-0 bottom-0 h-[48px] w-full" viewBox="0 0 400 48" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 46 C 160 46, 260 40, 330 22 S 390 2, 400 0" fill="none" stroke="#f3b947" strokeOpacity="0.55" strokeWidth="1.5" />
      </svg>
      <div className="relative z-10 max-w-[62%] space-y-3">
        <div className="text-[12px] font-semibold tracking-[0.16em] text-muted-foreground">{copy.eyebrow}</div>
        <h3 className="text-[20px] sm:text-[22px] font-bold leading-[1.2] tracking-[-0.02em] text-foreground">
          {copy.title}<br />
          <span className="text-primary">{copy.accent}</span>
        </h3>
        <Link href={copy.href}
          className="inline-flex items-center gap-2 rounded-full bg-[linear-gradient(135deg,#f8cd74,#eaa935)] px-5 py-2.5 text-[15px] font-semibold text-[#1d180d] shadow-[0_8px_22px_-10px_rgba(243,185,71,0.7)]">
          {copy.cta} <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------------------
   Transactions, in the reference's style
---------------------------------------------------------------------------- */

const TX_ICON: Record<string, React.ElementType> = {
  DEPOSIT: ArrowDownToLine,
  WITHDRAWAL: ArrowUpFromLine,
  TRANSFER_IN: ArrowLeftRight,
  TRANSFER_OUT: ArrowLeftRight,
  GIFT_SENT: Gift,
  GIFT_RECEIVED: Gift,
  FLIGHT_PURCHASE: Plane,
  TICKET_PURCHASE: Ticket,
  BILL_PAYMENT: Zap,
  REFUND: RotateCcw,
  CONVERSION: RefreshCw,
  FEE: Percent,
};
const TX_LABEL: Record<string, string> = {
  DEPOSIT: "Deposit",
  WITHDRAWAL: "Withdrawal",
  TRANSFER_IN: "Transfer in",
  TRANSFER_OUT: "Transfer out",
  GIFT_SENT: "Gift",
  GIFT_RECEIVED: "Gift received",
  FLIGHT_PURCHASE: "Flight",
  TICKET_PURCHASE: "Event tickets",
  BILL_PAYMENT: "Bill payment",
  REFUND: "Refund",
  CONVERSION: "Conversion",
  FEE: "Fee",
  INVESTMENT: "Investment",
  ROI_CREDIT: "Return",
};
const CREDIT = new Set(["DEPOSIT", "TRANSFER_IN", "ROI_CREDIT", "GIFT_RECEIVED", "REFUND"]);

function isCredit(tx: Transaction) {
  if (tx.type === "CONVERSION") return parseFloat(tx.balanceAfter) > parseFloat(tx.balanceBefore);
  return CREDIT.has(tx.type);
}

export function TxItem({ tx, hidden }: { tx: Transaction; hidden: boolean }) {
  const credit = isCredit(tx);
  const Icon = TX_ICON[tx.type] ?? ArrowLeftRight;
  const pending = tx.status === "PENDING";
  const failed = tx.status === "FAILED" || tx.status === "CANCELLED";
  const zero = splitAmount(tx.amount, tx.currency).isZero;
  return (
    <div className="flex items-center gap-3.5 py-3.5">
      <div className={cn(
        "w-11 h-11 rounded-full flex items-center justify-center shrink-0",
        credit && !failed ? "bg-success/15 text-success" : "bg-white/[0.05] text-foreground",
      )}>
        <Icon className="w-[19px] h-[19px]" strokeWidth={1.8} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[15px] font-semibold text-foreground truncate">{tx.description || TX_LABEL[tx.type] || tx.type}</div>
        <div className="text-[12.5px] text-muted-foreground truncate">
          {TX_LABEL[tx.type] ?? tx.type}{pending ? " · Pending" : failed ? ` · ${tx.status === "FAILED" ? "Failed" : "Cancelled"}` : ""}
        </div>
        <div className="text-[12.5px] text-muted-foreground">{format(new Date(tx.createdAt), "MMM d, h:mm a")}</div>
      </div>
      <div className={cn(
        "text-[15px] sm:text-[16px] font-semibold tabular-nums whitespace-nowrap",
        failed ? "text-muted-foreground line-through" : credit ? "text-success" : "text-foreground",
      )}>
        {hidden ? "••••" : pending && zero ? "In review" : formatAmount(credit ? tx.amount : `-${tx.amount}`, tx.currency, { sign: credit })}
      </div>
    </div>
  );
}

export function TxList({ transactions, hidden, empty }: { transactions: Transaction[]; hidden: boolean; empty?: string }) {
  if (!transactions.length) {
    return (
      <div className={cn(surface, "px-6 py-10 text-center")}>
        <div className="text-[14px] font-medium text-foreground">No transactions yet</div>
        <div className="text-[12.5px] text-muted-foreground mt-1">{empty ?? "Deposits, transfers and payments will appear here."}</div>
      </div>
    );
  }
  return (
    <div className={cn(surface, "px-5 divide-y divide-white/[0.06]")}>
      {transactions.map((tx) => <TxItem key={tx.id} tx={tx} hidden={hidden} />)}
    </div>
  );
}

/* ----------------------------------------------------------------------------
   Spend insight
---------------------------------------------------------------------------- */

const SPEND_COLORS: Record<string, string> = {
  bills: "bg-[#f3b947]",
  concierge: "bg-[#a78bfa]",
  transfers: "bg-[#6b7280]",
  other: "bg-[#3f4248]",
};

export function SpendInsight({ overview, hidden }: { overview: DashboardOverview; hidden: boolean }) {
  const total = parseFloat(overview.spend.total);
  return (
    <section className={cn(surface, "p-6 space-y-5")} aria-label="Spend insight">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-[19px] font-semibold tracking-[-0.02em] text-foreground">Spend Insight</h3>
          <p className="text-[14px] text-muted-foreground mt-1">
            {hidden ? "••••" : formatAmount(overview.spend.total, overview.currency)} spent this month
          </p>
        </div>
        <div className="w-11 h-11 rounded-full bg-white/[0.05] flex items-center justify-center" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor" className="text-foreground"><rect x="2" y="8" width="3" height="8" rx="1" /><rect x="7.5" y="3" width="3" height="13" rx="1" /><rect x="13" y="6" width="3" height="10" rx="1" /></svg>
        </div>
      </div>
      {total > 0 ? (
        <>
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-white/[0.06]" role="img"
            aria-label={overview.spend.categories.map((c) => `${c.label} ${Math.round((parseFloat(c.amount) / total) * 100)}%`).join(", ")}>
            {overview.spend.categories.map((c) => (
              <div key={c.key} className={cn("h-full first:rounded-l-full last:rounded-r-full", SPEND_COLORS[c.key])}
                style={{ width: `${(parseFloat(c.amount) / total) * 100}%` }} />
            ))}
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {overview.spend.categories.map((c) => (
              <div key={c.key} className="flex items-center gap-2 text-[13.5px] text-foreground">
                <span className={cn("w-3 h-3 rounded-full", SPEND_COLORS[c.key])} />
                {c.label} {Math.round((parseFloat(c.amount) / total) * 100)}%
              </div>
            ))}
          </div>
        </>
      ) : (
        <p className="text-[13px] text-muted-foreground">Nothing spent yet this month.</p>
      )}
    </section>
  );
}

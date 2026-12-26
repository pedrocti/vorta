import { useState, type ReactNode } from "react";
import { Link } from "wouter";
import { format } from "date-fns";
import {
  ArrowLineDown, ArrowLineUp, PaperPlaneTilt, PiggyBank, ChartLineUp, CallBell, Receipt, DotsNine,
  Wallet, Coins, ArrowsLeftRight, Gift, Airplane, Ticket, Lightning, ArrowCounterClockwise, ArrowsClockwise,
  Percent, Clock, FileText, Eye, EyeSlash, CaretRight, ArrowRight, ArrowUp, ArrowDown, ChartBar, Vault,
  type Icon,
} from "@phosphor-icons/react";
import type { Transaction, DashboardOverview } from "@workspace/api-client-react";
import { splitAmount, formatAmount, addAmounts, CURRENCY_NAMES } from "@/lib/money";
import { openMoreMenu } from "@/lib/moreMenu";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/* ----------------------------------------------------------------------------
   Shared surfaces and type
---------------------------------------------------------------------------- */

// One quiet surface for every card: a soft lift from the page, a hairline edge.
export const surface =
  "rounded-[26px] bg-[linear-gradient(165deg,hsl(220_9%_12.5%),hsl(222_9%_9.5%))] ring-1 ring-inset ring-white/[0.045] shadow-[0_24px_48px_-32px_rgb(0_0_0/0.95)]";

export function SectionHeader({ title, href, action = "View All" }: { title: string; href?: string; action?: string }) {
  return (
    <div className="flex items-end justify-between px-1 mb-4">
      <h2 className="text-[18px] font-semibold tracking-[-0.02em] text-foreground">{title}</h2>
      {href && (
        <Link href={href} className="inline-flex items-center gap-1 text-[13.5px] font-medium text-primary hover:opacity-80">
          {action} <ArrowRight size={15} weight="bold" />
        </Link>
      )}
    </div>
  );
}

// An icon in a round chip. Gold for the primary action, quiet for the rest.
export function IconChip({ icon: I, tone = "plain", size = 52 }: { icon: Icon; tone?: "gold" | "plain" | "success" | "muted"; size?: number }) {
  return (
    <span
      style={{ width: size, height: size }}
      className={cn(
        "inline-flex items-center justify-center rounded-full shrink-0",
        tone === "gold" && "bg-[linear-gradient(145deg,#fbd27a,#e8a434)] text-[#1d180d] shadow-[0_10px_26px_-10px_rgba(243,185,71,0.75)]",
        tone === "plain" && "bg-[hsl(220_9%_15%)] ring-1 ring-inset ring-white/[0.06] text-primary",
        tone === "success" && "bg-success/12 text-success",
        tone === "muted" && "bg-white/[0.05] text-foreground/85",
      )}
    >
      <I size={Math.round(size * 0.44)} weight="duotone" />
    </span>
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
      <path d="M0 112 C 150 112, 230 104, 290 70 S 370 8, 400 2" fill="none" stroke="url(#vh-sweep)" strokeWidth="7" filter="url(#vh-glow)" opacity="0.5" />
      <path d="M0 112 C 150 112, 230 104, 290 70 S 370 8, 400 2" fill="none" stroke="url(#vh-sweep)" strokeWidth="1.75" />
    </svg>
  );
}

export function Amount({ value, currency, hidden, size }: { value: string; currency: string; hidden: boolean; size: "hero" | "lg" | "md" }) {
  const sizes = { hero: "text-[38px] sm:text-[44px]", lg: "text-[40px] sm:text-[48px]", md: "text-[28px] sm:text-[32px]" };
  if (hidden) return <span className={cn("font-bold tracking-[-0.03em]", sizes[size])}>••••••</span>;
  const a = splitAmount(value, currency);
  return (
    <span className={cn("font-bold tracking-[-0.035em] tabular-nums leading-none", sizes[size])}>
      {a.negative && "-"}{a.symbol}{a.int}
      <span className="text-[0.6em] font-semibold text-foreground/80">.{a.dec}</span>
      {a.suffix && <span className="text-[0.42em] font-semibold text-muted-foreground ml-1.5">{a.suffix.trim()}</span>}
    </span>
  );
}

export function EyeToggle({ hidden, onToggle }: { hidden: boolean; onToggle: () => void }) {
  return (
    <button type="button" onClick={onToggle} aria-label={hidden ? "Show balance" : "Hide balance"}
      className="text-muted-foreground hover:text-foreground transition-colors">
      {hidden ? <EyeSlash size={18} /> : <Eye size={18} />}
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
  const savings = overview.savings;
  const hasSavings = overview.usdAccounting && !splitAmount(savings.balance, "USD").isZero;
  const total = hasSavings ? addAmounts(overview.balance, savings.balance) : overview.balance;
  // Until the USD migration, the headline figure is the main account only, so
  // it must not be called a total while other accounts hold money.
  const label = overview.usdAccounting || overview.accounts.length === 1 ? "Total Balance" : "Main Balance";
  return (
    <section className={cn(surface, "relative overflow-hidden min-h-[232px] px-6 py-7 sm:px-8 sm:py-8")} aria-label="Total balance">
      <img src="/hive-hero-vault.webp" alt="" aria-hidden="true"
        className="absolute inset-y-0 right-0 h-full w-[70%] object-cover object-right opacity-70 brightness-[0.72] saturate-[0.9] [mask-image:linear-gradient(90deg,transparent_0%,black_50%)]" />
      <img src="/hero-bee.webp" alt="" aria-hidden="true"
        className="absolute right-[21%] top-4 w-[80px] sm:w-[92px] -rotate-6 brightness-[0.82] drop-shadow-[0_6px_14px_rgba(0,0,0,0.6)] hidden min-[380px]:block" />
      {/* A dark wash from the left keeps the figures readable over the art. */}
      <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(90deg,hsl(222_10%_8%)_0%,hsl(222_10%_8%/0.94)_34%,hsl(222_10%_8%/0.6)_58%,hsl(222_10%_8%/0.2)_100%)]" />
      <GoldSweep className="left-0 right-0 bottom-0 h-[64px] w-full" />
      <div className="relative z-10 max-w-[64%] sm:max-w-[56%] flex flex-col gap-4">
        <div className="flex items-center gap-2 text-[14.5px] text-muted-foreground">
          {label} <EyeToggle hidden={hidden} onToggle={onToggle} />
        </div>
        <div className="text-foreground whitespace-nowrap"><Amount value={total} currency={overview.currency} hidden={hidden} size="hero" /></div>
        <div className="flex flex-col items-start gap-2.5">
          {!net.isZero && !hidden && (
            <div className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12.5px] font-medium",
              net.negative ? "bg-white/[0.06] text-muted-foreground" : "bg-success/14 text-success",
            )}>
              {net.negative ? <ArrowDown size={13} weight="bold" /> : <ArrowUp size={13} weight="bold" />}
              {formatAmount(overview.month.net, overview.currency, { sign: true })} this month
            </div>
          )}
          {hasSavings && !hidden && (
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[12.5px] text-muted-foreground">
              <span className="whitespace-nowrap">Main {formatAmount(overview.balance, overview.currency)}</span>
              <span className="whitespace-nowrap">HiveSave {formatAmount(savings.balance, "USD")}</span>
            </div>
          )}
          <PendingHeldLine overview={overview} hidden={hidden} />
        </div>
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
    <Link href="/accounts" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-muted-foreground hover:text-foreground">
      <Clock size={14} weight="duotone" className="text-primary" />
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
    <section className="relative overflow-hidden rounded-[26px] px-1 pt-4 pb-12" aria-label="Available balance">
      <GoldSweep className="right-0 bottom-0 h-[130px] w-[70%]" />
      <div className="relative z-10 flex flex-col gap-4">
        <div className="flex items-center gap-2 text-[15px] text-muted-foreground">
          Available Balance <EyeToggle hidden={hidden} onToggle={onToggle} />
        </div>
        <div className="text-foreground whitespace-nowrap"><Amount value={value} currency={currency} hidden={hidden} size="lg" /></div>
        {children}
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------------------
   Action rows: round icon chips with a label, no boxes
---------------------------------------------------------------------------- */

export type Action = { label: string; icon: Icon; href?: string; onClick?: () => void };

export const HOME_ACTIONS: Action[] = [
  { label: "Deposit", icon: ArrowLineDown, href: "/deposit" },
  { label: "Transfer", icon: PaperPlaneTilt, href: "/transfers/new" },
  { label: "Save", icon: PiggyBank, href: "/savings" },
  { label: "Invest", icon: ChartLineUp, href: "/invest" },
];

export const SERVICE_ACTIONS: Action[] = [
  { label: "Concierge", icon: CallBell, href: "/concierge" },
  { label: "Pay Bills", icon: Receipt, href: "/bills" },
  { label: "Withdraw", icon: ArrowLineUp, href: "/withdraw" },
  { label: "More", icon: DotsNine, onClick: openMoreMenu },
];

export const ACCOUNT_ACTIONS: Action[] = [
  { label: "Deposit", icon: ArrowLineDown, href: "/deposit" },
  { label: "Transfer", icon: PaperPlaneTilt, href: "/transfers/new" },
  { label: "Withdraw", icon: ArrowLineUp, href: "/withdraw" },
  { label: "Statement", icon: FileText, href: "/transactions" },
];

// `framed` sits the row on a card on large screens, where loose buttons would float.
export function ActionRow({ actions, highlightFirst = true, size = 56, framed = false }: { actions: Action[]; highlightFirst?: boolean; size?: number; framed?: boolean }) {
  return (
    <div className={cn("grid gap-2", framed && "lg:rounded-[26px] lg:bg-[linear-gradient(165deg,hsl(220_9%_12.5%),hsl(222_9%_9.5%))] lg:ring-1 lg:ring-inset lg:ring-white/[0.045] lg:px-4 lg:py-6")}
      style={{ gridTemplateColumns: `repeat(${actions.length}, minmax(0, 1fr))` }}>
      {actions.map((a, i) => {
        const body = (
          <>
            <IconChip icon={a.icon} tone={highlightFirst && i === 0 ? "gold" : "plain"} size={size} />
            <span className="text-[13px] font-medium text-foreground/90 leading-none">{a.label}</span>
          </>
        );
        const cls = "group flex flex-col items-center gap-2.5 py-1 rounded-2xl transition-transform active:scale-[0.96] hover:[&>span:first-child]:brightness-110";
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

function AccountRow({ href, icon, title, subtitle, amount }: { href: string; icon: Icon; title: string; subtitle: string; amount: string }) {
  return (
    <Link href={href} className="flex items-center gap-4 px-5 py-[18px] hover:bg-white/[0.02] transition-colors">
      <IconChip icon={icon} tone="plain" size={46} />
      <div className="min-w-0 flex-1">
        <div className="text-[15px] font-medium text-foreground truncate">{title}</div>
        <div className="text-[13px] text-muted-foreground truncate mt-0.5">{subtitle}</div>
      </div>
      <div className="text-[15.5px] font-semibold text-foreground tabular-nums whitespace-nowrap">{amount}</div>
      <CaretRight size={16} className="text-muted-foreground shrink-0" />
    </Link>
  );
}

export function AccountsList({ overview, hidden, username }: { overview: DashboardOverview; hidden: boolean; username?: string }) {
  const savings = overview.savings;
  return (
    <div className={cn(surface, "divide-y divide-white/[0.05] overflow-hidden")}>
      {overview.accounts.map((acc) => (
        <AccountRow key={acc.walletId} href={`/accounts?currency=${acc.currency}`}
          icon={acc.isPrimary ? Wallet : Coins}
          title={accountName(acc.currency, acc.isPrimary)}
          subtitle={acc.isPrimary && username ? `@${username}` : CURRENCY_NAMES[acc.currency] ?? acc.currency}
          amount={hidden ? "••••" : formatAmount(acc.balance, acc.currency)} />
      ))}
      {savings.activePlans > 0 && (
        <AccountRow href="/savings" icon={Vault} title="Savings"
          subtitle={`HiveSave · ${savings.activePlans} plan${savings.activePlans === 1 ? "" : "s"}`}
          amount={hidden ? "••••" : formatAmount(savings.balance, "USD")} />
      )}
    </div>
  );
}

/* ----------------------------------------------------------------------------
   Promotion: a real Vorta product with its real terms
---------------------------------------------------------------------------- */

export type PromoKind = { kind: "savings"; apr: string } | { kind: "card" } | { kind: "concierge" };

export function PromoCard({ promo }: { promo: PromoKind }) {
  const copy = promo.kind === "savings"
    ? { eyebrow: "HIVESAVE", title: "Grow your money", accent: `with up to ${promo.apr}% p.a.`, cta: "Start saving", href: "/savings/new" }
    : promo.kind === "card"
      ? { eyebrow: "VORTA CARD", title: "Spend anywhere", accent: "Visa is accepted", cta: "Apply now", href: "/card" }
      : { eyebrow: "VORTA CONCIERGE", title: "Bills, travel, gifts", accent: "handled for you", cta: "Start a request", href: "/concierge" };
  return (
    <section className={cn(surface, "relative overflow-hidden px-6 py-7 sm:px-8 min-h-[188px]")}>
      <div aria-hidden="true" className="absolute inset-0 opacity-[0.06] [background-image:url(&quot;data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='56' height='48' viewBox='0 0 56 48'><path d='M14 1 L42 1 L55 24 L42 47 L14 47 L1 24 Z' fill='none' stroke='%23f3b947' stroke-width='1.5'/></svg>&quot;)] [mask-image:linear-gradient(90deg,transparent_35%,black)]" />
      <img src="/hero-bee.webp" alt="" aria-hidden="true"
        className="absolute -right-2 bottom-1 w-[140px] sm:w-[168px] drop-shadow-[0_10px_24px_rgba(0,0,0,0.7)]" />
      <svg className="pointer-events-none absolute left-0 right-0 bottom-0 h-[48px] w-full" viewBox="0 0 400 48" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 46 C 160 46, 260 40, 330 22 S 390 2, 400 0" fill="none" stroke="#f3b947" strokeOpacity="0.5" strokeWidth="1.5" />
      </svg>
      <div className="relative z-10 max-w-[64%] flex flex-col items-start gap-4">
        <div className="text-[11.5px] font-semibold tracking-[0.18em] text-muted-foreground">{copy.eyebrow}</div>
        <h3 className="text-[20px] sm:text-[22px] font-bold leading-[1.22] tracking-[-0.02em] text-foreground">
          {copy.title}<br />
          <span className="text-primary">{copy.accent}</span>
        </h3>
        <Link href={copy.href}
          className="inline-flex items-center gap-2 rounded-full bg-[linear-gradient(135deg,#f8cd74,#eaa935)] px-5 py-2.5 text-[14.5px] font-semibold text-[#1d180d] shadow-[0_8px_22px_-10px_rgba(243,185,71,0.7)]">
          {copy.cta} <ArrowRight size={16} weight="bold" />
        </Link>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------------------
   Transactions
---------------------------------------------------------------------------- */

const TX_ICON: Record<string, Icon> = {
  DEPOSIT: ArrowLineDown,
  WITHDRAWAL: ArrowLineUp,
  TRANSFER_IN: ArrowsLeftRight,
  TRANSFER_OUT: ArrowsLeftRight,
  GIFT_SENT: Gift,
  GIFT_RECEIVED: Gift,
  FLIGHT_PURCHASE: Airplane,
  TICKET_PURCHASE: Ticket,
  BILL_PAYMENT: Lightning,
  REFUND: ArrowCounterClockwise,
  CONVERSION: ArrowsClockwise,
  FEE: Percent,
  SAVINGS_DEPOSIT: PiggyBank,
  SAVINGS_WITHDRAWAL: PiggyBank,
};
export const TX_LABEL: Record<string, string> = {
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
  SAVINGS_DEPOSIT: "To savings",
  SAVINGS_WITHDRAWAL: "From savings",
};
const CREDIT = new Set(["DEPOSIT", "TRANSFER_IN", "ROI_CREDIT", "GIFT_RECEIVED", "REFUND", "SAVINGS_WITHDRAWAL"]);

function isCredit(tx: Transaction) {
  if (tx.type === "CONVERSION") return parseFloat(tx.balanceAfter) > parseFloat(tx.balanceBefore);
  return CREDIT.has(tx.type);
}

export function TxItem({ tx, hidden }: { tx: Transaction; hidden: boolean }) {
  const credit = isCredit(tx);
  const I = TX_ICON[tx.type] ?? ArrowsLeftRight;
  const pending = tx.status === "PENDING";
  const failed = tx.status === "FAILED" || tx.status === "CANCELLED";
  const zero = splitAmount(tx.amount, tx.currency).isZero;
  return (
    <div className="flex items-center gap-4 py-4">
      <IconChip icon={I} tone={credit && !failed ? "success" : "muted"} size={44} />
      <div className="min-w-0 flex-1">
        <div className="text-[14.5px] font-semibold text-foreground truncate">{tx.description || TX_LABEL[tx.type] || tx.type}</div>
        <div className="text-[12.5px] text-muted-foreground truncate mt-0.5">
          {TX_LABEL[tx.type] ?? tx.type}{pending ? " · Pending" : failed ? ` · ${tx.status === "FAILED" ? "Failed" : "Cancelled"}` : ""}
          <span aria-hidden> · </span>{format(new Date(tx.createdAt), "MMM d, h:mm a")}
        </div>
      </div>
      <div className={cn(
        "text-[15px] font-semibold tabular-nums whitespace-nowrap",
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
      <div className={cn(surface, "px-6 py-12 text-center")}>
        <div className="text-[14px] font-medium text-foreground">No transactions yet</div>
        <div className="text-[12.5px] text-muted-foreground mt-1.5">{empty ?? "Deposits, transfers and payments will appear here."}</div>
      </div>
    );
  }
  return (
    <div className={cn(surface, "px-5 sm:px-6 py-1 divide-y divide-white/[0.05]")}>
      {transactions.map((tx) => <TxItem key={tx.id} tx={tx} hidden={hidden} />)}
    </div>
  );
}

/* ----------------------------------------------------------------------------
   Spend insight
---------------------------------------------------------------------------- */

const DEPLOY_COLORS: Record<string, string> = {
  savings: "bg-[#34d399]",
  concierge: "bg-[#a78bfa]",
  investments: "bg-[#60a5fa]",
};

// Money in over the last 30 days against money the user has deployed: HiveSave,
// concierge and investments. Money out that wasn't deployed is listed underneath,
// so nothing is hidden. "Deploy money" lets them choose savings or investing.
export function SpendInsight({ overview, hidden }: { overview: DashboardOverview; hidden: boolean }) {
  const { spend } = overview;
  const { deployed } = spend;
  const [choosing, setChoosing] = useState(false);
  const dep = parseFloat(deployed.total);
  const inn = parseFloat(spend.moneyIn);
  const flowMax = Math.max(dep, inn, 0.01);
  const money = (v: string) => (hidden ? "••••" : formatAmount(v, "USD"));
  const pct = (v: string) => (dep > 0 ? Math.round((parseFloat(v) / dep) * 100) : 0);
  return (
    <section className={cn(surface, "p-6 sm:p-7 flex flex-col gap-6")} aria-label="Spend insight">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-[18px] font-semibold tracking-[-0.02em] text-foreground">Spend Insight</h3>
          <p className="text-[13px] text-muted-foreground mt-1">Last {spend.periodDays} days</p>
        </div>
        <IconChip icon={ChartBar} tone="muted" size={42} />
      </div>

      <div className="flex flex-col gap-3" aria-label="Money in and deployed">
        {([["In", spend.moneyIn, inn, "bg-[#34d399]"], ["Deployed", deployed.total, dep, "bg-[#f3b947]"]] as const).map(([label, v, n, color]) => (
          <div key={label} className="flex items-center gap-3">
            <span className="w-[70px] text-[12.5px] text-muted-foreground">{label}</span>
            <div className="flex-1 h-2 rounded-full bg-white/[0.06] overflow-hidden">
              <div className={cn("h-full rounded-full", color)} style={{ width: `${Math.max(n > 0 ? 3 : 0, (n / flowMax) * 100)}%` }} />
            </div>
            <span className="min-w-[88px] text-right text-[13.5px] font-medium tabular-nums text-foreground">{money(v)}</span>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-4">
        <p className="text-[12px] font-medium uppercase tracking-[0.08em] text-muted-foreground">Where it's deployed</p>
        {dep > 0 ? (
          <div className="flex h-2.5 w-full gap-1 overflow-hidden" role="img"
            aria-label={deployed.items.map((c) => `${c.label} ${pct(c.amount)}%`).join(", ")}>
            {deployed.items.filter((c) => parseFloat(c.amount) > 0).map((c) => (
              <div key={c.key} className={cn("h-full rounded-full", DEPLOY_COLORS[c.key])}
                style={{ width: `${(parseFloat(c.amount) / dep) * 100}%` }} />
            ))}
          </div>
        ) : (
          <div className="h-2.5 w-full rounded-full bg-white/[0.06]" aria-hidden="true" />
        )}
        <ul className="flex flex-col gap-3">
          {deployed.items.map((c) => (
            <li key={c.key} className="flex items-center gap-2.5 text-[13.5px]">
              <span className={cn("w-2.5 h-2.5 rounded-full shrink-0", DEPLOY_COLORS[c.key])} />
              <span className="flex-1 text-foreground/90">{c.label}</span>
              <span className="tabular-nums text-foreground">{money(c.amount)}</span>
              <span className="w-10 text-right tabular-nums text-muted-foreground text-[12.5px]">{pct(c.amount)}%</span>
            </li>
          ))}
        </ul>
        {deployed.notDeployed.length > 0 && (
          <p className="text-[12px] text-muted-foreground">
            Not deployed: {deployed.notDeployed.map((x) => `${x.label.toLowerCase()} ${money(x.amount)}`).join(" · ")}
          </p>
        )}
      </div>

      <button type="button" onClick={() => setChoosing(true)}
        className="inline-flex items-center justify-center gap-2 rounded-full border border-[#8a6a32]/25 bg-[linear-gradient(135deg,#3f3524,#4b3e26)] px-5 py-3 text-[14px] font-semibold text-[#e6c78a] hover:brightness-110">
        Deploy money <ArrowRight size={16} weight="bold" />
      </button>

      <Dialog open={choosing} onOpenChange={setChoosing}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-[420px] rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="pr-8 text-left">Where do you want to put your money?</DialogTitle>
            <DialogDescription className="text-left">Choose one. You can always come back for the other.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2.5">
            {([
              { href: "/savings", icon: PiggyBank, tone: "bg-[#34d399]/15 text-[#34d399]", title: "Save with HiveSave", sub: "Goals, auto-save and interest" },
              { href: "/invest", icon: ChartLineUp, tone: "bg-[#60a5fa]/15 text-[#60a5fa]", title: "Invest", sub: "Explore investment options" },
            ] as const).map((o) => (
              <Link key={o.href} href={o.href} onClick={() => setChoosing(false)}
                className="flex items-center gap-3.5 rounded-2xl bg-white/[0.04] ring-1 ring-inset ring-white/[0.06] p-4 hover:bg-white/[0.07]">
                <span className={cn("grid place-items-center w-11 h-11 rounded-full", o.tone)}><o.icon size={22} weight="duotone" /></span>
                <span className="flex-1">
                  <span className="block text-[14.5px] font-medium text-foreground">{o.title}</span>
                  <span className="block text-[12.5px] text-muted-foreground">{o.sub}</span>
                </span>
                <CaretRight size={16} className="text-muted-foreground" />
              </Link>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}

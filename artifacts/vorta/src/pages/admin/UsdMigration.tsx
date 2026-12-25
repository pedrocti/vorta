import { useMemo, useState } from "react";
import { Link } from "wouter";
import { format } from "date-fns";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Download, Loader2, ShieldAlert, ArrowRight, ChevronDown } from "lucide-react";
import {
  useGetMe,
  useAdminGetBalanceMigration,
  getAdminGetBalanceMigrationQueryKey,
  useAdminPreviewBalanceMigration,
  useAdminExecuteBalanceMigration,
  useAdminGetBalanceMigrationRun,
  getAdminGetBalanceMigrationRunQueryKey,
} from "@workspace/api-client-react";
import type {
  BalanceMigrationPlan,
  BalanceMigrationRates,
  BalanceMigrationBlocker,
  BalanceMigrationResult,
} from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const CURRENCIES = ["USDT", "EUR", "GBP"] as const;
type Cur = (typeof CURRENCIES)[number];
const errorText = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);

// Where an admin closes each kind of open item.
function blockerHref(b: { kind: string; id: string }): string {
  if (b.kind === "PENDING_CREDIT") return "/admin/credits/pending";
  if (b.kind === "WITHDRAWAL") return "/admin/withdrawals";
  if (b.kind === "CONCIERGE") return `/admin/concierge/${b.id}`;
  return `/admin/transfers/${b.id}`;
}
const BLOCKER_LABEL: Record<string, string> = {
  PENDING_CREDIT: "Pending credit",
  WITHDRAWAL: "Pending withdrawal",
  TRANSFER: "Transfer holding funds",
  CONCIERGE: "Concierge holding funds",
};

function csv(rows: (string | number)[][]): string {
  return rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
}
function download(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

// "1250.5" -> "$1,250.50". String-only, so nothing is lost to floating point.
function usd(value: string): string {
  const [whole, fraction = ""] = value.split(".");
  return `$${whole!.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${fraction.padEnd(2, "0")}`;
}

const panel = "bg-card/50 backdrop-blur-sm border-border/50";

export default function AdminUsdMigration() {
  const qc = useQueryClient();
  const { data: me } = useGetMe();
  const { data: status, isLoading } = useAdminGetBalanceMigration({
    query: { queryKey: getAdminGetBalanceMigrationQueryKey(), refetchInterval: 20000 },
  });
  const previewMut = useAdminPreviewBalanceMigration();
  const executeMut = useAdminExecuteBalanceMigration();

  const [rates, setRates] = useState<Record<Cur, { rate: string; source: string }>>({
    USDT: { rate: "1.0000", source: "" },
    EUR: { rate: "", source: "" },
    GBP: { rate: "", source: "" },
  });
  const [scopeText, setScopeText] = useState("");
  const [preview, setPreview] = useState<{ key: string; plan: BalanceMigrationPlan } | null>(null);
  const [backup, setBackup] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [note, setNote] = useState("");
  const [result, setResult] = useState<BalanceMigrationResult | null>(null);

  const isSuper = me?.role === "SUPER_ADMIN";
  const heldCurrencies = new Set((status?.remaining ?? []).map((r) => r.currency));

  // Only the currencies with a rate typed in are sent; the server says which are missing.
  const request = useMemo(() => {
    const r: BalanceMigrationRates = {};
    for (const c of CURRENCIES) {
      if (rates[c].rate.trim() || rates[c].source.trim()) r[c] = { rate: rates[c].rate.trim(), source: rates[c].source.trim() };
    }
    const userIds = scopeText.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
    return { rates: r, ...(userIds.length ? { userIds } : {}) };
  }, [rates, scopeText]);
  const requestKey = JSON.stringify(request);
  const current = preview && preview.key === requestKey ? preview.plan : null;
  const stale = !!preview && preview.key !== requestKey;

  const refresh = () => qc.invalidateQueries({ queryKey: getAdminGetBalanceMigrationQueryKey() });

  const runPreview = () => {
    setResult(null);
    previewMut.mutate(
      { data: request },
      {
        onSuccess: (plan) => { setPreview({ key: requestKey, plan }); setBackup(false); setConfirmText(""); refresh(); },
        onError: (err) => { setPreview(null); toast.error(errorText(err, "Preview failed")); },
      },
    );
  };

  const canRun = !!current && isSuper && current.blockers.length === 0 && current.missingRates.length === 0
    && current.rows.length > 0 && backup && confirmText === "MIGRATE";

  const runMigration = () => {
    if (!current || !canRun) return;
    executeMut.mutate(
      { data: { ...request, fingerprint: current.fingerprint, confirm: "MIGRATE", backupConfirmed: true, ...(note.trim() ? { note: note.trim() } : {}) } },
      {
        onSuccess: (res) => {
          setResult(res);
          setPreview(null);
          setConfirmText("");
          setBackup(false);
          toast.success(`Moved ${res.walletCount} balance(s) · ${usd(res.usdTotal)} credited`);
          refresh();
        },
        onError: (err) => { toast.error(errorText(err, "Migration failed")); setPreview(null); refresh(); },
      },
    );
  };

  const exportPlan = (plan: BalanceMigrationPlan) => {
    download(`usd-migration-preview-${format(new Date(), "yyyyMMdd-HHmm")}.csv`, csv([
      ["email", "name", "user_id", "wallet_id", "currency", "balance", "rate", "rate_source", "usd_credit", "usd_before", "usd_after"],
      ...plan.rows.map((r) => [r.email, r.name, r.userId, r.sourceWalletId, r.currency, r.balance, r.rate, r.rateSource, r.usdCredit, r.usdBalanceBefore, r.usdBalanceAfter]),
      ...plan.dust.map((d) => [d.email, "", d.userId, d.sourceWalletId, d.currency, d.balance, "", "left in place (under half a cent)", "0.00", "", ""]),
    ]));
  };

  if (isLoading || !status) {
    return <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-40 w-full" /><Skeleton className="h-64 w-full" /></div>;
  }

  return (
    <div className="space-y-6 page-enter max-w-5xl">
      <PageHeader
        title="USD Migration"
        description="Move every user's USDT, EUR and GBP balance into their USD account at rates you set. Preview first; nothing changes until a super admin runs it."
      />

      {/* Where things stand */}
      <Card className={panel}>
        <CardContent className="p-5 grid gap-4 sm:grid-cols-[1fr_2fr]">
          <div>
            <div className="text-xs text-muted-foreground mb-1">USD accounting</div>
            <div className={cn("inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-medium",
              status.usdAccounting ? "bg-success/15 text-success" : "bg-secondary text-muted-foreground")}>
              {status.usdAccounting ? "On" : "Off"}
            </div>
            <p className="text-xs text-muted-foreground mt-2">
              Set by the <code className="font-mono">USD_ACCOUNTING</code> variable in Railway. Turn it on right after the migration.
            </p>
          </div>
          <div>
            <div className="text-xs text-muted-foreground mb-2">Legacy balances still to move</div>
            {status.remaining.length === 0 ? (
              <div className="flex items-center gap-2 text-sm text-success"><CheckCircle2 className="w-4 h-4" /> None. Every balance is in USD.</div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {status.remaining.map((r) => (
                  <div key={r.currency} className="rounded-xl border border-border/60 px-3 py-2">
                    <div className="text-sm font-semibold">{r.balance} {r.currency}</div>
                    <div className="text-xs text-muted-foreground">{r.wallets} wallet{r.wallets === 1 ? "" : "s"}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Step 1: open items */}
      <Step n={1} title="Close open items in legacy currencies"
        done={status.blockers.length === 0}
        hint="Anything still pending in USDT, EUR or GBP would come back to a legacy wallet after the migration, so it must be finished first.">
        {status.blockers.length === 0 ? (
          <div className="flex items-center gap-2 text-sm text-success"><CheckCircle2 className="w-4 h-4" /> Nothing open.</div>
        ) : (
          <BlockerList items={status.blockers} />
        )}
        {status.warnings.length > 0 && (
          <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-sm">
            <div className="flex items-center gap-2 font-medium text-amber-400 mb-1"><AlertTriangle className="w-4 h-4" /> {status.warnings.length} transfer request(s) priced in a legacy currency</div>
            <p className="text-xs text-muted-foreground mb-2">They don't hold money, so they don't block the run, but once USD accounting is on they can't be paid. Re-quote or reject them.</p>
            <ul className="space-y-1">
              {status.warnings.map((w) => (
                <li key={w.id}><Link href={`/admin/transfers/${w.id}`} className="text-xs hover:text-primary">{w.email} · {w.label} · {w.amount} {w.currency} →</Link></li>
              ))}
            </ul>
          </div>
        )}
      </Step>

      {/* Step 2: rates and preview */}
      <Step n={2} title="Enter rates and preview" done={!!current && current.rows.length > 0 && current.missingRates.length === 0}
        hint="USD per one unit of each currency, and where the rate comes from. The preview reads balances only and changes nothing.">
        <div className="grid gap-3 sm:grid-cols-3">
          {CURRENCIES.map((c) => (
            <div key={c} className={cn("rounded-xl border p-3 space-y-2", heldCurrencies.has(c) ? "border-primary/40" : "border-border/50 opacity-80")}>
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">{c} → USD</span>
                {heldCurrencies.has(c) && <span className="text-[11px] text-primary">needed</span>}
              </div>
              <Input inputMode="decimal" placeholder={c === "USDT" ? "1.0000" : c === "EUR" ? "e.g. 1.0850" : "e.g. 1.2700"}
                value={rates[c].rate} onChange={(e) => setRates({ ...rates, [c]: { ...rates[c], rate: e.target.value } })} />
              <Input placeholder={c === "USDT" ? "e.g. Par, confirmed" : "e.g. ECB reference rate, 26 Dec"}
                value={rates[c].source} onChange={(e) => setRates({ ...rates, [c]: { ...rates[c], source: e.target.value } })} />
            </div>
          ))}
        </div>
        <div className="mt-4 space-y-1.5">
          <label className="text-xs text-muted-foreground">Limit to some users (optional): emails or user ids, separated by commas or new lines. Leave empty for everyone.</label>
          <Textarea rows={2} value={scopeText} onChange={(e) => setScopeText(e.target.value)} placeholder="e.g. your own account first, as a pilot" />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button onClick={runPreview} disabled={previewMut.isPending}>
            {previewMut.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} Preview
          </Button>
          {stale && <span className="text-xs text-amber-400">Rates or users changed. Preview again.</span>}
        </div>

        {current && <PlanView plan={current} onExport={() => exportPlan(current)} />}
      </Step>

      {/* Step 3: run */}
      <Step n={3} title="Back up, then run" done={!!result}
        hint="Runs the exact plan you previewed in one database transaction: all of it happens, or none of it. If any balance changed since the preview, it refuses.">
        {!isSuper && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground"><ShieldAlert className="w-4 h-4" /> Only a super admin can run the migration.</div>
        )}
        {isSuper && !current && !result && <p className="text-sm text-muted-foreground">Preview first.</p>}
        {isSuper && current && (
          <div className="space-y-4">
            <label className="flex items-start gap-3 text-sm cursor-pointer">
              <input type="checkbox" className="mt-1 accent-[hsl(var(--primary))]" checked={backup} onChange={(e) => setBackup(e.target.checked)} />
              <span>I have taken a fresh backup of the production database in Railway, after closing the open items above.</span>
            </label>
            <Input placeholder="Note for the record (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">Type MIGRATE to confirm</label>
              <Input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} autoComplete="off" className="max-w-[220px] font-mono" />
            </div>
            <Button onClick={runMigration} disabled={!canRun || executeMut.isPending} className="w-full sm:w-auto">
              {executeMut.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Move {current.rows.length} balance{current.rows.length === 1 ? "" : "s"} · credit {usd(current.usdTotal)}
            </Button>
            {(current.blockers.length > 0 || current.missingRates.length > 0) && (
              <p className="text-xs text-amber-400">Close the open items and fill every needed rate, then preview again.</p>
            )}
          </div>
        )}
        {result && (
          <div className="rounded-xl border border-success/30 bg-success/5 p-4 text-sm space-y-1">
            <div className="flex items-center gap-2 font-medium text-success"><CheckCircle2 className="w-4 h-4" /> Done: {result.walletCount} balance(s) moved, {usd(result.usdTotal)} credited.</div>
            {result.totals.map((t) => <div key={t.currency} className="text-xs text-muted-foreground">{t.balance} {t.currency} → {usd(t.usd)} across {t.wallets} wallet(s)</div>)}
            {result.dust.length > 0 && <div className="text-xs text-muted-foreground">{result.dust.length} balance(s) under half a cent were left in place.</div>}
            <div className="text-xs text-muted-foreground pt-1">Next: turn on <code className="font-mono">USD_ACCOUNTING=on</code> in Railway.</div>
          </div>
        )}
      </Step>

      {/* History */}
      <Card className={panel}>
        <CardContent className="p-5">
          <h3 className="text-base font-semibold mb-3">Past runs</h3>
          {status.history.length === 0 ? (
            <p className="text-sm text-muted-foreground">No runs yet.</p>
          ) : (
            <div className="divide-y divide-border/50">
              {status.history.map((h) => <HistoryRow key={h.id} run={h} />)}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Step({ n, title, hint, done, children }: { n: number; title: string; hint: string; done: boolean; children: React.ReactNode }) {
  return (
    <Card className={panel}>
      <CardContent className="p-5">
        <div className="flex items-start gap-3 mb-4">
          <div className={cn("w-7 h-7 rounded-full flex items-center justify-center text-sm font-semibold shrink-0",
            done ? "bg-success/15 text-success" : "bg-primary/15 text-primary")}>
            {done ? <CheckCircle2 className="w-4 h-4" /> : n}
          </div>
          <div>
            <h3 className="text-base font-semibold leading-7">{title}</h3>
            <p className="text-xs text-muted-foreground">{hint}</p>
          </div>
        </div>
        {children}
      </CardContent>
    </Card>
  );
}

function BlockerList({ items }: { items: BalanceMigrationBlocker[] }) {
  return (
    <ul className="space-y-2">
      {items.map((b) => (
        <li key={`${b.kind}-${b.id}`}>
          <Link href={blockerHref(b)} className="flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2.5 hover:border-destructive/60">
            <div className="min-w-0">
              <div className="text-sm font-medium truncate">{BLOCKER_LABEL[b.kind]} · {b.amount} {b.currency}</div>
              <div className="text-xs text-muted-foreground truncate">{b.email} · {b.label}</div>
            </div>
            <ArrowRight className="w-4 h-4 shrink-0 text-muted-foreground" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

function PlanView({ plan, onExport }: { plan: BalanceMigrationPlan; onExport: () => void }) {
  return (
    <div className="mt-5 space-y-4">
      {plan.missingRates.length > 0 && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-sm text-amber-400">
          Enter a rate for {plan.missingRates.join(", ")}: some users hold it.
        </div>
      )}
      {plan.blockers.length > 0 && <BlockerList items={plan.blockers} />}

      <div className="grid gap-3 sm:grid-cols-4">
        {plan.totals.map((t) => (
          <div key={t.currency} className="rounded-xl border border-border/60 p-3">
            <div className="text-xs text-muted-foreground">{t.currency} · {t.wallets} wallet{t.wallets === 1 ? "" : "s"}</div>
            <div className="text-sm font-semibold">{t.balance} {t.currency}</div>
            <div className="text-xs text-primary">→ {usd(t.usd)}</div>
          </div>
        ))}
        <div className="rounded-xl border border-primary/40 bg-primary/5 p-3">
          <div className="text-xs text-muted-foreground">Total USD credited</div>
          <div className="text-lg font-bold">{usd(plan.usdTotal)}</div>
        </div>
      </div>

      {plan.rows.length > 0 && (
        <div className="rounded-xl border border-border/60 overflow-hidden">
          <div className="hidden md:grid grid-cols-[2fr_1fr_1fr_1fr_1.3fr] gap-3 px-4 py-2 text-[11px] uppercase tracking-wider text-muted-foreground bg-secondary/40">
            <span>User</span><span>Balance</span><span>Rate</span><span>USD credit</span><span>USD before → after</span>
          </div>
          <div className="divide-y divide-border/50 max-h-[420px] overflow-y-auto">
            {plan.rows.map((r) => (
              <div key={r.sourceWalletId} className="grid grid-cols-2 md:grid-cols-[2fr_1fr_1fr_1fr_1.3fr] gap-x-3 gap-y-1 px-4 py-2.5 text-sm">
                <div className="col-span-2 md:col-span-1 min-w-0">
                  <div className="truncate">{r.name || r.email}</div>
                  <div className="text-xs text-muted-foreground truncate">{r.email}</div>
                </div>
                <div>{r.balance} {r.currency}</div>
                <div className="text-muted-foreground">× {r.rate}</div>
                <div className="font-semibold text-primary">{usd(r.usdCredit)}</div>
                <div className="text-xs text-muted-foreground">{usd(r.usdBalanceBefore)} → {usd(r.usdBalanceAfter)}</div>
              </div>
            ))}
          </div>
        </div>
      )}
      {plan.rows.length === 0 && plan.missingRates.length === 0 && (
        <p className="text-sm text-muted-foreground">Nothing to move{plan.scope ? " for these users" : ""}.</p>
      )}

      {plan.dust.length > 0 && (
        <p className="text-xs text-muted-foreground">
          {plan.dust.length} balance(s) are worth less than half a cent at these rates. They stay exactly where they are and remain visible to the user.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
        <Button variant="outline" size="sm" onClick={onExport}><Download className="w-3.5 h-3.5 mr-1.5" /> Download preview (CSV)</Button>
        <span>Plan ID <code className="font-mono">{plan.fingerprint.slice(0, 12)}</code></span>
      </div>
    </div>
  );
}

function HistoryRow({ run }: { run: { id: string; executedAt: string; walletCount: number; usdTotal: string; executedByEmail: string; note?: string | null; scopeUserIds?: string[] | null } }) {
  const [open, setOpen] = useState(false);
  const { data } = useAdminGetBalanceMigrationRun(run.id, {
    query: { queryKey: getAdminGetBalanceMigrationRunQueryKey(run.id), enabled: open },
  });
  const exportRun = () => {
    if (!data) return;
    download(`usd-migration-${run.id}.csv`, csv([
      ["email", "user_id", "currency", "original_balance", "usd_rate", "rate_source", "usd_credit", "debit_tx", "credit_tx"],
      ...data.items.map((i) => [i.email, i.userId, i.currency, i.originalBalance, i.usdRate, i.rateSource, i.usdCredit, i.debitTransactionId, i.creditTransactionId]),
    ]));
  };
  return (
    <div className="py-3">
      <button onClick={() => setOpen(!open)} className="w-full flex items-center justify-between gap-3 text-left">
        <div className="min-w-0">
          <div className="text-sm font-medium">{format(new Date(run.executedAt), "d MMM yyyy, HH:mm")} · {run.walletCount} wallet(s) · {usd(run.usdTotal)}</div>
          <div className="text-xs text-muted-foreground truncate">
            by {run.executedByEmail}{run.scopeUserIds ? ` · limited to ${run.scopeUserIds.length} user(s)` : " · all users"}{run.note ? ` · ${run.note}` : ""}
          </div>
        </div>
        <ChevronDown className={cn("w-4 h-4 shrink-0 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="mt-3 space-y-2">
          {!data ? <Skeleton className="h-16 w-full" /> : (
            <>
              <div className="space-y-1">
                {data.items.map((i) => (
                  <div key={i.id} className="flex justify-between gap-3 text-xs">
                    <span className="truncate text-muted-foreground">{i.email}</span>
                    <span className="shrink-0">{i.originalBalance} {i.currency} × {i.usdRate} = <span className="text-primary">{usd(i.usdCredit)}</span></span>
                  </div>
                ))}
              </div>
              <Button variant="outline" size="sm" onClick={exportRun}><Download className="w-3.5 h-3.5 mr-1.5" /> Download (CSV)</Button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

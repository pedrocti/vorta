import { useEffect, useState } from "react";
import { format } from "date-fns";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Play } from "lucide-react";
import {
  useGetMe, useAdminGetSavings, getAdminGetSavingsQueryKey, useAdminUpdateSavingsSettings, useAdminRunSavingsJobs,
} from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { formatAmount } from "@/lib/money";
import { cn } from "@/lib/utils";

const panel = "bg-card/50 backdrop-blur-sm border-border/50";
const errorText = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);
const trim = (v: string) => (v.includes(".") ? v.replace(/0+$/, "").replace(/\.$/, "") : v);

export default function AdminSavings() {
  const qc = useQueryClient();
  const { data: me } = useGetMe();
  const { data, isLoading } = useAdminGetSavings({ query: { queryKey: getAdminGetSavingsQueryKey(), refetchInterval: 30000 } });
  const saveMut = useAdminUpdateSavingsSettings();
  const runMut = useAdminRunSavingsJobs();
  const [form, setForm] = useState({ enabled: false, flexibleApr: "", lockedApr: "", earlyBreakPenaltyPct: "", minLockDays: "", maxLockDays: "" });
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (data && !loaded) {
      const s = data.settings;
      setForm({ enabled: s.enabled, flexibleApr: trim(s.flexibleApr), lockedApr: trim(s.lockedApr), earlyBreakPenaltyPct: trim(s.earlyBreakPenaltyPct), minLockDays: String(s.minLockDays), maxLockDays: String(s.maxLockDays) });
      setLoaded(true);
    }
  }, [data, loaded]);

  if (isLoading || !data) return <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-64 w-full" /></div>;
  const s = data.stats;

  const save = () => saveMut.mutate({
    data: { ...form, minLockDays: Number(form.minLockDays), maxLockDays: Number(form.maxLockDays) },
  }, {
    onSuccess: () => { toast.success("HiveSave settings saved"); qc.invalidateQueries({ queryKey: getAdminGetSavingsQueryKey() }); },
    onError: (err) => toast.error(errorText(err, "Couldn't save")),
  });

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  return (
    <div className="space-y-6 page-enter max-w-5xl">
      <PageHeader title="HiveSave" description="Savings plans: rates, early-break penalty and lock limits. Interest is added daily; auto-saves and maturities run every 5 minutes." />

      <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
        {[
          { l: "Total in savings", v: formatAmount(s.totalBalance, "USD") },
          { l: "Active plans", v: `${s.activePlans} (${s.activeLocks} locked)` },
          { l: "Interest paid", v: formatAmount(s.interestPaid, "USD") },
          { l: "Penalties kept", v: formatAmount(s.penaltiesKept, "USD") },
        ].map((t) => (
          <Card key={t.l} className={panel}><CardContent className="p-4">
            <div className="text-xs text-muted-foreground">{t.l}</div>
            <div className="text-lg font-semibold mt-1 tabular-nums">{t.v}</div>
          </CardContent></Card>
        ))}
      </div>

      <Card className={panel}>
        <CardContent className="p-5 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold">Open for new plans</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                {data.usdAccounting ? "Users can create plans and add money while this is on. Taking money out always works." : "USD accounting is off, so users can't save yet even if this is on."}
              </p>
            </div>
            <button type="button" role="switch" aria-checked={form.enabled} onClick={() => setForm({ ...form, enabled: !form.enabled })}
              className={cn("relative h-7 w-12 rounded-full transition-colors shrink-0", form.enabled ? "bg-primary" : "bg-secondary")}>
              <span className={cn("absolute top-1 h-5 w-5 rounded-full bg-white transition-all", form.enabled ? "left-6" : "left-1")} />
            </button>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="space-y-1.5"><span className="text-xs text-muted-foreground">Flex rate (% a year)</span><Input inputMode="decimal" value={form.flexibleApr} onChange={set("flexibleApr")} /></label>
            <label className="space-y-1.5"><span className="text-xs text-muted-foreground">Lock rate (% a year)</span><Input inputMode="decimal" value={form.lockedApr} onChange={set("lockedApr")} /></label>
            <label className="space-y-1.5"><span className="text-xs text-muted-foreground">Early break penalty (% of balance)</span><Input inputMode="decimal" value={form.earlyBreakPenaltyPct} onChange={set("earlyBreakPenaltyPct")} /></label>
            <label className="space-y-1.5"><span className="text-xs text-muted-foreground">Shortest lock (days)</span><Input inputMode="numeric" value={form.minLockDays} onChange={set("minLockDays")} /></label>
            <label className="space-y-1.5"><span className="text-xs text-muted-foreground">Longest lock (days)</span><Input inputMode="numeric" value={form.maxLockDays} onChange={set("maxLockDays")} /></label>
          </div>
          <p className="text-xs text-muted-foreground">
            The Flex rate applies to every Flex plan from the next day. A Lock keeps the rate and penalty it was created with.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={save} disabled={saveMut.isPending}>{saveMut.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} Save settings</Button>
            {me?.role === "SUPER_ADMIN" && (
              <Button variant="outline" disabled={runMut.isPending} onClick={() => runMut.mutate(undefined, {
                onSuccess: (r) => { toast.success(`Ran: ${r.accrued} interest, ${r.matured} matured, ${r.autosaved} auto-saved`); qc.invalidateQueries({ queryKey: getAdminGetSavingsQueryKey() }); },
                onError: (err) => toast.error(errorText(err, "Run failed")),
              })}>
                {runMut.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Play className="w-4 h-4 mr-2" />} Run jobs now
              </Button>
            )}
            <span className="text-xs text-muted-foreground">Last changed {format(new Date(data.settings.updatedAt), "d MMM yyyy, HH:mm")}</span>
          </div>
        </CardContent>
      </Card>

      <Card className={panel}>
        <CardContent className="p-0">
          <div className="px-5 pt-5 pb-3 flex items-center justify-between">
            <h3 className="text-base font-semibold">Recent plans</h3>
            <span className="text-xs text-muted-foreground">{s.savers} saver(s) · {s.autosaving} on auto-save</span>
          </div>
          {data.plans.length === 0 ? (
            <p className="px-5 pb-5 text-sm text-muted-foreground">No plans yet.</p>
          ) : (
            <div className="divide-y divide-border/50">
              {data.plans.map((p) => (
                <div key={p.id} className="grid grid-cols-2 md:grid-cols-[2fr_1fr_1fr_1fr] gap-2 px-5 py-3 text-sm">
                  <div className="min-w-0">
                    <div className="truncate font-medium">{p.name} <span className="text-xs text-muted-foreground">· {p.kind}</span></div>
                    <div className="text-xs text-muted-foreground truncate">{p.email}</div>
                  </div>
                  <div className="tabular-nums">{formatAmount(p.balance, "USD")}<div className="text-xs text-success">+{formatAmount(p.interestEarned, "USD")}</div></div>
                  <div className="text-xs text-muted-foreground">{p.status}{p.autosaveActive ? " · auto" : ""}</div>
                  <div className="text-xs text-muted-foreground">{p.maturesAt ? `Unlocks ${format(new Date(p.maturesAt), "d MMM yyyy")}` : "Flex"}</div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

import { useEffect, useState } from "react";
import { Save, Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  useAdminListFees,
  useAdminUpdateFee,
  getAdminListFeesQueryKey,
} from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

type FeeRow = {
  key: string;
  label: string;
  category: string;
  percentageRate: string;
  enabled: boolean;
  description?: string | null;
  lastUpdatedBy?: string | null;
  lastUpdatedAt: string;
};

type Edits = Record<string, { percentageRate: string; enabled: boolean }>;

const CATEGORY_LABELS: Record<string, string> = {
  transfer: "Transfers",
  deposit: "Deposits",
  withdrawal: "Withdrawals",
  concierge: "Concierge",
  card: "Card",
};

export default function AdminFees() {
  const qc = useQueryClient();
  const { data, isLoading } = useAdminListFees();
  const updateMut = useAdminUpdateFee();
  const [edits, setEdits] = useState<Edits>({});

  // Hydrate edits from server data
  useEffect(() => {
    if (data && Object.keys(edits).length === 0) {
      const initial: Edits = {};
      for (const row of data as FeeRow[]) {
        initial[row.key] = { percentageRate: row.percentageRate, enabled: row.enabled };
      }
      setEdits(initial);
    }
  }, [data, edits]);

  const refresh = () => qc.invalidateQueries({ queryKey: getAdminListFeesQueryKey() });

  const isDirty = (row: FeeRow) => {
    const e = edits[row.key];
    if (!e) return false;
    return e.percentageRate !== row.percentageRate || e.enabled !== row.enabled;
  };

  const handleSave = (row: FeeRow) => {
    const e = edits[row.key];
    if (!e) return;
    const rate = parseFloat(e.percentageRate);
    if (isNaN(rate) || rate < 0 || rate > 100) {
      toast.error("Percentage must be between 0 and 100");
      return;
    }
    updateMut.mutate(
      { key: row.key, data: { percentageRate: rate, enabled: e.enabled } },
      {
        onSuccess: () => { toast.success(`${row.label} saved`); refresh(); },
        onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Save failed"),
      },
    );
  };

  const handleReset = (row: FeeRow) => {
    setEdits((prev) => ({
      ...prev,
      [row.key]: { percentageRate: row.percentageRate, enabled: row.enabled },
    }));
  };

  if (isLoading) return <FeesSkeleton />;

  const rows = (data ?? []) as FeeRow[];
  const byCategory = rows.reduce<Record<string, FeeRow[]>>((acc, r) => {
    (acc[r.category] ??= []).push(r);
    return acc;
  }, {});

  return (
    <div className="space-y-6 max-w-4xl">
      <PageHeader
        title="Fee Schedule"
        description="Percentage fees charged per service. Users see the fee at review before submitting."
      />

      <div className="space-y-6">
        {Object.entries(byCategory).map(([cat, list]) => (
          <div key={cat}>
            <h2 className="text-[11px] uppercase tracking-[0.15em] font-semibold text-muted-foreground mb-3">
              {CATEGORY_LABELS[cat] ?? cat}
            </h2>
            <Card>
              <CardContent className="p-0 divide-y divide-border/50">
                {list.map((row) => {
                  const e = edits[row.key] ?? { percentageRate: row.percentageRate, enabled: row.enabled };
                  const dirty = isDirty(row);
                  return (
                    <div key={row.key} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[13.5px] font-semibold text-foreground">{row.label}</span>
                          {!e.enabled && (
                            <span className="text-[9.5px] uppercase tracking-[0.15em] text-warning bg-warning/10 border border-warning/30 rounded-full px-1.5 py-0.5 font-medium">
                              Disabled
                            </span>
                          )}
                        </div>
                        <div className="text-[11.5px] text-muted-foreground mt-0.5 truncate">
                          {row.description || row.key}
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="flex items-center gap-1.5">
                          <Input
                            type="number"
                            step="0.001"
                            min="0"
                            max="100"
                            value={e.percentageRate}
                            onChange={(ev) => {
                              const v = ev.target.value;
                              setEdits((prev) => ({ ...prev, [row.key]: { ...e, percentageRate: v } }));
                            }}
                            className={cn("w-24 h-10 font-mono text-right", dirty && "border-primary/60")}
                          />
                          <span className="text-[12px] text-muted-foreground">%</span>
                        </div>
                        <Switch
                          checked={e.enabled}
                          onCheckedChange={(v) => setEdits((prev) => ({ ...prev, [row.key]: { ...e, enabled: v } }))}
                        />
                        {dirty && (
                          <>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleReset(row)}
                              className="h-9"
                              disabled={updateMut.isPending}
                              aria-label="Reset"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              onClick={() => handleSave(row)}
                              className="h-9"
                              disabled={updateMut.isPending}
                            >
                              {updateMut.isPending ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <>
                                  <Save className="w-3.5 h-3.5 mr-1" /> Save
                                </>
                              )}
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          </div>
        ))}
      </div>
    </div>
  );
}

function FeesSkeleton() {
  return (
    <div className="space-y-6 max-w-4xl">
      <Skeleton className="h-8 w-48" />
      {[0, 1, 2].map((i) => (
        <div key={i} className="space-y-2">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-32 w-full rounded-xl" />
        </div>
      ))}
    </div>
  );
}

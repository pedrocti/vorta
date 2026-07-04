import { useState } from "react";
import { useLocation } from "wouter";
import { Coins, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  useListDepositAssets,
  useCreateDepositSession,
} from "@workspace/api-client-react";
import type { Asset } from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const FIAT = new Set(["EUR", "USD", "GBP"]);

export default function Deposit() {
  const [, setLocation] = useLocation();
  const { data: assets, isLoading } = useListDepositAssets();
  const createSession = useCreateDepositSession();
  const [selected, setSelected] = useState<Asset | null>(null);

  const handleSelect = (asset: Asset) => {
    if (FIAT.has(asset.asset.toUpperCase())) {
      setLocation("/deposit/fiat");
      return;
    }
    setSelected(asset);
  };

  const handleStart = () => {
    if (!selected) return;
    createSession.mutate(
      { data: { asset: selected.asset, network: selected.network } },
      {
        onSuccess: (session) => {
          setLocation(`/deposit/sessions/${session.id}`);
        },
        onError: (err: unknown) => {
          const message = err instanceof Error ? err.message : "Failed to start deposit";
          toast.error(message);
        },
      },
    );
  };

  return (
    <div className="space-y-6 page-enter">
      <PageHeader
        title="Deposit"
        description="Vorta is blockchain-native. Pick the asset you're sending, then we'll show you the receiving address."
      />

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[...Array(6)].map((_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-xl" />
          ))}
        </div>
      ) : !assets || assets.length === 0 ? (
        <EmptyState
          icon={Coins}
          title="No deposit assets available"
          description="An admin hasn't configured any deposit wallets yet. Check back shortly."
        />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {assets.map((a) => {
              const key = `${a.asset}-${a.network}`;
              const isSelected =
                selected?.asset === a.asset && selected?.network === a.network;
              return (
                <button
                  key={key}
                  onClick={() => handleSelect(a)}
                  className={cn(
                    "text-left rounded-xl border bg-card/50 backdrop-blur-sm p-4 transition-all",
                    "hover:border-primary/40 hover:bg-card",
                    isSelected
                      ? "border-primary ring-2 ring-primary/30"
                      : "border-border/50",
                  )}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-mono text-sm font-semibold tracking-tight">{a.asset}</span>
                    <span className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground px-2 py-0.5 rounded-full bg-secondary/50 border border-border/50">
                      {a.network}
                    </span>
                  </div>
                  {a.label && (
                    <div className="text-xs text-muted-foreground truncate">{a.label}</div>
                  )}
                  <div className="text-[11px] text-muted-foreground mt-2 font-mono">
                    Min: {a.minDeposit} {a.asset}
                  </div>
                </button>
              );
            })}
          </div>

          <Card className="bg-card/50 backdrop-blur-sm border-border/50">
            <CardContent className="p-4 flex items-center justify-between gap-4">
              <div className="text-sm">
                {selected ? (
                  <>
                    <span className="text-muted-foreground">Selected: </span>
                    <span className="font-mono font-medium">
                      {selected.asset} on {selected.network}
                    </span>
                  </>
                ) : (
                  <span className="text-muted-foreground">Pick an asset to continue</span>
                )}
              </div>
              <Button
                disabled={!selected || createSession.isPending}
                onClick={handleStart}
              >
                {createSession.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  "Get deposit address"
                )}
              </Button>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

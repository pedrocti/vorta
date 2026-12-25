import { useState } from "react";
import { useLocation } from "wouter";
import { CaretRight, CircleNotch, Coins } from "@phosphor-icons/react";
import { toast } from "sonner";
import { useListDepositAssets, useCreateDepositSession } from "@workspace/api-client-react";
import type { Asset } from "@workspace/api-client-react";
import { EmptyState } from "@/components/shared/EmptyState";
import { Skeleton } from "@/components/ui/skeleton";
import { surface } from "@/components/home/HomeParts";
import { StepHeader } from "@/components/deposit/DepositParts";
import { cn } from "@/lib/utils";

const FIAT = new Set(["EUR", "USD", "GBP"]);

// "10.00000000" → "10", "0.00050000" → "0.0005"
function trimZeros(v: string) {
  return v.includes(".") ? v.replace(/0+$/, "").replace(/\.$/, "") : v;
}

// Step 2 (crypto): pick the coin and network. Tapping one opens its deposit address.
export default function DepositCrypto() {
  const [, setLocation] = useLocation();
  const { data: assets, isLoading } = useListDepositAssets();
  const createSession = useCreateDepositSession();
  const [opening, setOpening] = useState<string | null>(null);

  const start = (a: Asset) => {
    if (FIAT.has(a.asset.toUpperCase())) { setLocation("/deposit/fiat"); return; }
    if (opening) return;
    const key = `${a.asset}-${a.network}`;
    setOpening(key);
    createSession.mutate(
      { data: { asset: a.asset, network: a.network } },
      {
        onSuccess: (session) => setLocation(`/deposit/sessions/${session.id}`),
        onError: (err: unknown) => {
          setOpening(null);
          toast.error(err instanceof Error ? err.message : "Couldn't start the deposit");
        },
      },
    );
  };

  return (
    <div className="max-w-xl mx-auto page-enter">
      <StepHeader back="/deposit" title="Deposit crypto"
        sub="Pick the coin and network you're sending. We'll show you the address next." />

      {isLoading ? (
        <div className={cn(surface, "p-2 space-y-1")}>
          {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-[68px] w-full rounded-[18px]" />)}
        </div>
      ) : !assets || assets.length === 0 ? (
        <EmptyState icon={Coins} title="No deposit coins available"
          description="Deposit wallets haven't been set up yet. Check back shortly or use a merchant." />
      ) : (
        <div className={cn(surface, "p-2")} role="list" aria-label="Coins you can deposit">
          {assets.map((a, i) => {
            const key = `${a.asset}-${a.network}`;
            const busy = opening === key;
            return (
              <button
                key={key}
                role="listitem"
                onClick={() => start(a)}
                disabled={!!opening && !busy}
                className={cn(
                  "w-full flex items-center gap-4 px-3.5 py-3.5 rounded-[20px] text-left transition-colors hover:bg-white/[0.035] disabled:opacity-50",
                  i > 0 && "border-t border-white/[0.04] rounded-t-none",
                )}
              >
                <span className="w-11 h-11 rounded-full bg-[hsl(220_9%_15%)] ring-1 ring-inset ring-white/[0.06] flex items-center justify-center font-mono text-[11.5px] font-semibold text-primary shrink-0">
                  {a.asset.slice(0, 4)}
                </span>
                <span className="flex-1 min-w-0">
                  <span className="flex items-center gap-2">
                    <span className="text-[15px] font-medium text-foreground">{a.asset}</span>
                    <span className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground px-2 py-0.5 rounded-full bg-white/[0.05]">{a.network}</span>
                  </span>
                  <span className="block text-[12px] text-muted-foreground mt-0.5 truncate">
                    {a.label ? `${a.label} · ` : ""}Min {trimZeros(a.minDeposit)} {a.asset}
                  </span>
                </span>
                {busy
                  ? <CircleNotch size={18} className="animate-spin text-primary shrink-0" />
                  : <CaretRight size={18} className="text-muted-foreground shrink-0" />}
              </button>
            );
          })}
        </div>
      )}

      <p className="text-[12px] text-muted-foreground text-center mt-5 px-4">
        Only send the coin on the network you pick. Coins sent on another network can be lost.
      </p>
    </div>
  );
}

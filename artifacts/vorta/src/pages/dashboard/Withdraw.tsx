import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { AlertTriangle, ShieldAlert, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  useListWithdrawalAssets,
  useCreateWithdrawal,
  useGetMe,
} from "@workspace/api-client-react";
import type { WithdrawalAssetInfo } from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Wallet } from "lucide-react";

export default function Withdraw() {
  const [, setLocation] = useLocation();
  const { data: assets, isLoading: assetsLoading } = useListWithdrawalAssets();
  const { data: me } = useGetMe();
  const createWithdrawal = useCreateWithdrawal();

  const [selected, setSelected] = useState<WithdrawalAssetInfo | null>(null);
  const [destinationAddress, setDestinationAddress] = useState("");
  const [amount, setAmount] = useState("");
  const [totpCode, setTotpCode] = useState("");

  const has2FA = me?.twoFactorEnabled === true;
  const isKycVerified = me?.kycStatus === "APPROVED";

  // Reset address/amount when asset changes
  useEffect(() => {
    setDestinationAddress("");
    setAmount("");
  }, [selected?.asset, selected?.network]);

  const canSubmit = () => {
    if (!selected) return false;
    if (!destinationAddress.trim()) return false;
    if (!amount || !/^[0-9]+(\.[0-9]+)?$/.test(amount) || parseFloat(amount) <= 0) return false;
    if (has2FA && !/^[0-9]{6}$/.test(totpCode)) return false;
    if (selected.maxPerTx && parseFloat(amount) > parseFloat(selected.maxPerTx)) return false;
    if (!selected.withdrawEnabled) return false;
    return true;
  };

  const handleSubmit = () => {
    if (!selected) return;
    createWithdrawal.mutate(
      {
        data: {
          asset: selected.asset,
          network: selected.network,
          destinationAddress: destinationAddress.trim(),
          amount,
          totpCode: has2FA ? totpCode : null,
        },
      },
      {
        onSuccess: () => {
          toast.success("Withdrawal submitted — an admin will review it shortly.");
          setLocation("/withdraw/history");
        },
        onError: (err: unknown) => {
          const msg = err instanceof Error ? err.message : "Withdrawal failed";
          toast.error(msg);
        },
      },
    );
  };

  return (
    <div className="space-y-6 page-enter max-w-2xl">
      <PageHeader
        title="Withdraw"
        description="Send crypto from your Vorta balance to an external wallet. Manual admin approval required."
        actions={
          <Button variant="outline" onClick={() => setLocation("/withdraw/history")} size="sm">
            History
          </Button>
        }
      />

      {has2FA === false && (
        <div className="flex items-start gap-2.5 rounded-lg border border-warning/30 bg-warning/5 p-3 text-xs">
          <ShieldAlert className="w-4 h-4 text-warning shrink-0 mt-0.5" />
          <div>
            <div className="font-medium text-foreground">Two-factor authentication off</div>
            <div className="text-muted-foreground mt-0.5">
              We strongly recommend enabling 2FA before withdrawing.{" "}
              <button onClick={() => setLocation("/profile")} className="text-primary hover:underline">
                Enable 2FA
              </button>
            </div>
          </div>
        </div>
      )}

      {!isKycVerified && (
        <div className="flex items-start gap-2.5 rounded-lg border border-border/60 bg-secondary/20 p-3 text-xs">
          <AlertTriangle className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
          <div>
            <div className="font-medium text-foreground">KYC not verified</div>
            <div className="text-muted-foreground mt-0.5">
              Some assets may not be withdrawable, or have lower limits, until KYC is approved.{" "}
              <button onClick={() => setLocation("/kyc")} className="text-primary hover:underline">
                Go to KYC
              </button>
            </div>
          </div>
        </div>
      )}

      <Card className="bg-card/50 backdrop-blur-sm border-border/50">
        <CardContent className="p-5 space-y-5">
          <div>
            <div className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-2">Asset</div>
            {assetsLoading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {[...Array(2)].map((_, i) => <Skeleton key={i} className="h-20 w-full rounded-xl" />)}
              </div>
            ) : !assets || assets.length === 0 ? (
              <EmptyState
                icon={Wallet}
                title="No assets available"
                description="Withdrawals aren't configured yet. Check back shortly."
                className="border-0 rounded-none bg-transparent"
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {assets.map((a) => {
                  const key = `${a.asset}-${a.network}`;
                  const isSelected = selected?.asset === a.asset && selected?.network === a.network;
                  const disabled = !a.withdrawEnabled || a.maxPerTx === null;
                  return (
                    <button
                      key={key}
                      onClick={() => !disabled && setSelected(a)}
                      disabled={disabled}
                      className={cn(
                        "text-left rounded-xl border p-3 transition-all",
                        disabled
                          ? "border-border/30 bg-secondary/10 opacity-50 cursor-not-allowed"
                          : "bg-card/50 hover:border-primary/40 hover:bg-card",
                        isSelected
                          ? "border-primary ring-2 ring-primary/30"
                          : "border-border/50",
                      )}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-mono text-sm font-semibold">{a.asset}</span>
                        <span className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground px-2 py-0.5 rounded-full bg-secondary/50 border border-border/50">
                          {a.network}
                        </span>
                      </div>
                      <div className="text-[11px] text-muted-foreground font-mono">
                        {disabled
                          ? "Not available for your tier"
                          : a.maxPerTx
                            ? `Max per tx: ${a.maxPerTx} ${a.asset}`
                            : "No per-tx cap"}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {selected && (
            <>
              <div>
                <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">
                  Destination address ({selected.network})
                </label>
                <Input
                  value={destinationAddress}
                  onChange={(e) => setDestinationAddress(e.target.value)}
                  placeholder={`Your external ${selected.asset} address`}
                  className="font-mono text-xs"
                />
                <div className="flex items-start gap-1.5 mt-1.5 text-[11px] text-muted-foreground">
                  <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5 text-warning" />
                  <span>
                    Double-check the network. Sending to the wrong network may result in permanent loss.
                  </span>
                </div>
              </div>

              <div>
                <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">
                  Amount
                </label>
                <Input
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="font-mono"
                  inputMode="decimal"
                />
                {selected.maxPerTx && (
                  <div className="text-[11px] text-muted-foreground mt-1.5 font-mono">
                    Max per transaction: {selected.maxPerTx} {selected.asset}
                  </div>
                )}
              </div>

              {has2FA && (
                <div>
                  <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">
                    Two-factor code
                  </label>
                  <Input
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
                    placeholder="123456"
                    className="font-mono tracking-[0.2em] text-center text-base"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                  />
                  <div className="text-[11px] text-muted-foreground mt-1.5">
                    Enter the 6-digit code from your authenticator app.
                  </div>
                </div>
              )}

              <Button
                onClick={handleSubmit}
                disabled={!canSubmit() || createWithdrawal.isPending}
                className="w-full"
              >
                {createWithdrawal.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  `Submit withdrawal${amount && selected ? ` of ${amount} ${selected.asset}` : ""}`
                )}
              </Button>

              <div className="text-[11px] text-muted-foreground text-center">
                Your balance will be debited on submit. If rejected, it's refunded in full.
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

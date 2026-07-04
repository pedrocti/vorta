import { useState, useMemo } from "react";
import { useLocation } from "wouter";
import {
  ArrowLeft, ArrowRight, Send, Loader2, Check, User,
  Bitcoin, Landmark, Banknote, Globe, Smartphone,
  Wallet, AlertTriangle, Info,
} from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetMe,
  useCreateTransfer,
  getListMyTransfersQueryKey,
} from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

// COMPLIANCE: mock wallet balances for now — replace with a real useMyWallets hook once wired.
// Since users can already deposit and withdraw, this is a placeholder until the wallet-list endpoint exists.
type Wallet = { currency: string; balance: string };

const DEST_TYPES = [
  {
    value: "INTERNAL_USER",
    label: "Send to Vorta user",
    hint: "Instant, no fee — recipient must be a Vorta user",
    icon: User,
    color: "text-primary bg-primary/10 border-primary/30",
    featured: true,
  },
  {
    value: "CRYPTO_WALLET",
    label: "Crypto wallet",
    hint: "Send to any external crypto address",
    icon: Bitcoin,
    color: "text-amber-400 bg-amber-500/10 border-amber-400/30",
    featured: false,
  },
  {
    value: "BANK_WIRE",
    label: "Bank wire",
    hint: "International or domestic bank wire",
    icon: Landmark,
    color: "text-sky-400 bg-sky-500/10 border-sky-400/30",
    featured: false,
  },
  {
    value: "ACH",
    label: "ACH transfer",
    hint: "US-only ACH bank transfer",
    icon: Banknote,
    color: "text-emerald-400 bg-emerald-500/10 border-emerald-400/30",
    featured: false,
  },
  {
    value: "SEPA_INTERNATIONAL",
    label: "SEPA / International",
    hint: "European IBAN or international wire",
    icon: Globe,
    color: "text-purple-400 bg-purple-500/10 border-purple-400/30",
    featured: false,
  },
  {
    value: "ONLINE_PAYMENT",
    label: "Online payment",
    hint: "PayPal, Wise, Revolut, Cash App, Zelle",
    icon: Smartphone,
    color: "text-pink-400 bg-pink-500/10 border-pink-400/30",
    featured: false,
  },
] as const;

type DestType = typeof DEST_TYPES[number]["value"];

export default function TransferNew() {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { data: user } = useGetMe();
  const createMut = useCreateTransfer();

  // Wallets — hardcoded for now. Replace with real wallet fetch when available.
  // In real flow, this list comes from the dashboard summary.
  const wallets: Wallet[] = useMemo(() => [
    { currency: "USDT", balance: "500.00" },
    { currency: "EUR",  balance: "0.00" },
    { currency: "USD",  balance: "0.00" },
    { currency: "GBP",  balance: "0.00" },
  ], []);

  const [sourceCurrency, setSourceCurrency] = useState<string>("");
  const [amount, setAmount] = useState("");
  const [destType, setDestType] = useState<DestType | "">("");
  const [destDetails, setDestDetails] = useState<Record<string, string>>({});
  const [memo, setMemo] = useState("");

  const sourceWallet = wallets.find((w) => w.currency === sourceCurrency);
  const availableBalance = sourceWallet ? parseFloat(sourceWallet.balance) : 0;

  const amountValid = amount !== "" && parseFloat(amount) > 0 && parseFloat(amount) <= availableBalance;
  const destValid = destType !== "" && isDestinationValid(destType as DestType, destDetails);

  const isKycVerified = user?.kycStatus === "APPROVED";

  const handleSubmit = () => {
    if (!sourceCurrency || !amountValid || !destValid) {
      toast.error("Please complete all required fields");
      return;
    }

    createMut.mutate({
      data: {
        sourceCurrency,
        sourceAmount: amount,
        destinationType: destType as DestType,
        destinationDetails: destDetails as unknown as Record<string, unknown>,
        userMemo: memo.trim() || null,
      },
    }, {
      onSuccess: () => {
        toast.success(destType === "INTERNAL_USER"
          ? "Transfer completed instantly."
          : "Transfer submitted for review.");
        queryClient.invalidateQueries({ queryKey: getListMyTransfersQueryKey() });
        setLocation(`/transfers`);
      },
      onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Failed to submit"),
    });
  };

  if (!user) {
    return <Skeleton className="h-96 rounded-2xl" />;
  }

  return (
    <div className="space-y-6 page-enter max-w-2xl mx-auto">
      <Button variant="ghost" size="sm" onClick={() => setLocation("/transfers")}>
        <ArrowLeft className="w-4 h-4 mr-1" /> Back
      </Button>

      <PageHeader
        title="New transfer"
        description="Send crypto or fiat to any destination — or another Vorta user."
      />

      {!isKycVerified && (
        <div className="rounded-xl border border-warning/40 bg-warning/5 p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-warning shrink-0 mt-0.5" />
          <div className="text-sm">
            <div className="font-medium text-foreground mb-1">KYC required</div>
            <div className="text-muted-foreground text-xs leading-relaxed">
              Complete identity verification before making transfers.{" "}
              <button onClick={() => setLocation("/kyc")} className="text-primary hover:underline">Start now</button>.
            </div>
          </div>
        </div>
      )}

      {/* Step 1 — Source wallet */}
      <StepCard number="1" title="Which wallet?" active>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {wallets.map((w) => {
            const hasBalance = parseFloat(w.balance) > 0;
            const selected = sourceCurrency === w.currency;
            return (
              <button
                key={w.currency}
                type="button"
                onClick={() => hasBalance && setSourceCurrency(w.currency)}
                disabled={!hasBalance}
                className={cn(
                  "rounded-xl border p-3 text-left transition-all",
                  !hasBalance && "opacity-40 cursor-not-allowed border-border/30 bg-secondary/10",
                  hasBalance && selected && "border-primary bg-primary/5 ring-2 ring-primary/30",
                  hasBalance && !selected && "border-border/50 bg-secondary/10 hover:border-border hover:bg-secondary/20",
                )}
              >
                <div className="flex items-start justify-between gap-2 mb-1">
                  <div className="flex items-center gap-2">
                    <Wallet className="w-3.5 h-3.5 text-muted-foreground" />
                    <span className="text-xs font-semibold">{w.currency}</span>
                  </div>
                  {selected && <Check className="w-3.5 h-3.5 text-primary" />}
                </div>
                <div className="text-base font-semibold tabular-nums">{w.balance}</div>
                <div className="text-[10px] text-muted-foreground">Available</div>
              </button>
            );
          })}
        </div>
      </StepCard>

      {/* Step 2 — Amount */}
      <StepCard number="2" title="How much?" active={!!sourceCurrency} disabled={!sourceCurrency}>
        <div className="space-y-2">
          <div className="relative">
            <Input
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))}
              placeholder="0.00"
              className="text-2xl font-semibold tabular-nums h-14 pr-16"
              inputMode="decimal"
              disabled={!sourceCurrency}
            />
            <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2">
              <span className="text-sm text-muted-foreground font-medium">{sourceCurrency || "—"}</span>
            </div>
          </div>
          {sourceCurrency && (
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">
                Available: <span className="text-foreground font-mono">{availableBalance.toFixed(2)} {sourceCurrency}</span>
              </span>
              <button
                type="button"
                onClick={() => setAmount(availableBalance.toString())}
                className="text-primary hover:underline text-[11px] font-medium uppercase tracking-wide"
              >
                Use max
              </button>
            </div>
          )}
          {amount && parseFloat(amount) > availableBalance && (
            <div className="text-xs text-danger">Amount exceeds available balance</div>
          )}
        </div>
      </StepCard>

      {/* Step 3 — Destination type */}
      <StepCard number="3" title="Where's it going?" active={amountValid} disabled={!amountValid}>
        <div className="space-y-2">
          {DEST_TYPES.map((t) => {
            const Icon = t.icon;
            const selected = destType === t.value;
            return (
              <button
                key={t.value}
                type="button"
                onClick={() => { setDestType(t.value); setDestDetails({}); }}
                className={cn(
                  "w-full rounded-xl border p-3 text-left transition-all flex items-center gap-3",
                  selected
                    ? "border-primary bg-primary/5 ring-2 ring-primary/30"
                    : "border-border/50 bg-secondary/10 hover:border-border hover:bg-secondary/20",
                  t.featured && !selected && "border-primary/40 bg-primary/[0.03]",
                )}
              >
                <div className={cn("w-9 h-9 rounded-lg border flex items-center justify-center shrink-0", t.color)}>
                  <Icon className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-sm font-semibold">{t.label}</span>
                    {t.featured && (
                      <span className="text-[9px] uppercase tracking-[0.1em] px-1.5 py-0.5 rounded bg-primary/15 border border-primary/30 text-primary font-medium">
                        Instant
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-muted-foreground">{t.hint}</div>
                </div>
                {selected && <Check className="w-4 h-4 text-primary shrink-0" />}
              </button>
            );
          })}
        </div>
      </StepCard>

      {/* Step 4 — Destination fields (dynamic) */}
      {destType && (
        <StepCard number="4" title="Destination details" active>
          <DestinationFields
            type={destType as DestType}
            values={destDetails}
            onChange={setDestDetails}
          />
        </StepCard>
      )}

      {/* Step 5 — Memo + submit */}
      {destValid && (
        <>
          <StepCard number="5" title="Memo (optional)" active>
            <Textarea
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="What's this for? Helps you remember later."
              rows={2}
            />
          </StepCard>

          {/* Summary + submit */}
          <Card className="bg-primary/5 backdrop-blur-sm border-primary/30">
            <CardContent className="p-5 space-y-4">
              <div className="flex items-start gap-2">
                <Info className="w-4 h-4 text-primary mt-0.5" />
                <div className="text-sm">
                  <div className="font-semibold mb-1">Review</div>
                  <div className="text-xs text-muted-foreground leading-relaxed">
                    {destType === "INTERNAL_USER"
                      ? "This transfer completes instantly. Both wallets update the moment you submit."
                      : "Our team reviews every non-user transfer, quotes a fee, and processes it once you accept the quote. You'll see updates in your transfer history."}
                  </div>
                </div>
              </div>

              <div className="rounded-lg bg-background/40 border border-border/40 p-3 space-y-1.5 text-xs">
                <SummaryRow label="Sending" value={`${amount} ${sourceCurrency}`} mono />
                <SummaryRow label="To" value={DEST_TYPES.find((d) => d.value === destType)?.label ?? "—"} />
                {destType === "INTERNAL_USER" && destDetails.recipientEmail && (
                  <SummaryRow label="Recipient" value={destDetails.recipientEmail} mono />
                )}
                {destType === "CRYPTO_WALLET" && destDetails.address && (
                  <SummaryRow label="Wallet" value={truncateMiddle(destDetails.address, 8, 6)} mono />
                )}
                {destType === "BANK_WIRE" && destDetails.holderName && (
                  <SummaryRow label="Holder" value={destDetails.holderName} />
                )}
                {destType === "ACH" && destDetails.holderName && (
                  <SummaryRow label="Holder" value={destDetails.holderName} />
                )}
                {destType === "SEPA_INTERNATIONAL" && destDetails.iban && (
                  <SummaryRow label="IBAN" value={truncateMiddle(destDetails.iban, 6, 4)} mono />
                )}
                {destType === "ONLINE_PAYMENT" && destDetails.provider && (
                  <SummaryRow label="Via" value={destDetails.provider} />
                )}
                {memo && <SummaryRow label="Memo" value={memo} />}
              </div>

              <Button
                size="lg"
                className="w-full"
                onClick={handleSubmit}
                disabled={!isKycVerified || createMut.isPending}
              >
                {createMut.isPending ? (
                  <><Loader2 className="w-4 h-4 animate-spin mr-2" /> Submitting…</>
                ) : (
                  <>
                    {destType === "INTERNAL_USER" ? "Send now" : "Submit transfer"}
                    <ArrowRight className="w-4 h-4 ml-1.5" />
                  </>
                )}
              </Button>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

// ============================================================
// Helper components
// ============================================================
function StepCard({ number, title, active, disabled, children }: {
  number: string; title: string; active?: boolean; disabled?: boolean; children: React.ReactNode;
}) {
  return (
    <Card className={cn(
      "bg-card/50 backdrop-blur-sm transition-all",
      active ? "border-border/50" : "border-border/30",
      disabled && "opacity-50 pointer-events-none",
    )}>
      <CardContent className="p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-2">
          <div className={cn(
            "w-6 h-6 rounded-full border flex items-center justify-center text-[10px] font-bold",
            active ? "bg-primary text-primary-foreground border-primary" : "bg-secondary/40 text-muted-foreground border-border/40",
          )}>
            {number}
          </div>
          <h3 className="text-sm font-semibold tracking-tight">{title}</h3>
        </div>
        {children}
      </CardContent>
    </Card>
  );
}

function SummaryRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className={cn("text-right min-w-0 break-all", mono ? "font-mono" : "")}>{value}</span>
    </div>
  );
}

function DestinationFields({ type, values, onChange }: {
  type: DestType; values: Record<string, string>; onChange: (v: Record<string, string>) => void;
}) {
  const set = (k: string, v: string) => onChange({ ...values, [k]: v });

  if (type === "INTERNAL_USER") {
    return (
      <div className="space-y-3">
        <Field label="Recipient email" required>
          <Input
            value={values.recipientEmail ?? ""}
            onChange={(e) => set("recipientEmail", e.target.value)}
            placeholder="ada@example.com"
            type="email"
            autoComplete="off"
          />
          <div className="text-[11px] text-muted-foreground mt-1">Must be an existing KYC-verified Vorta user.</div>
        </Field>
        <Field label="Note to recipient (optional)">
          <Input
            value={values.note ?? ""}
            onChange={(e) => set("note", e.target.value)}
            placeholder="Thanks for lunch"
            maxLength={140}
          />
        </Field>
      </div>
    );
  }

  if (type === "CRYPTO_WALLET") {
    return (
      <div className="space-y-3">
        <Field label="Network" required>
          <Select value={values.network ?? ""} onValueChange={(v) => set("network", v)}>
            <SelectTrigger><SelectValue placeholder="Select network" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ERC20">Ethereum (ERC20)</SelectItem>
              <SelectItem value="TRC20">Tron (TRC20)</SelectItem>
              <SelectItem value="BEP20">BSC (BEP20)</SelectItem>
              <SelectItem value="Polygon">Polygon</SelectItem>
              <SelectItem value="Solana">Solana</SelectItem>
              <SelectItem value="Bitcoin">Bitcoin</SelectItem>
              <SelectItem value="Other">Other (describe in memo)</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Field label="Wallet address" required>
          <Input
            value={values.address ?? ""}
            onChange={(e) => set("address", e.target.value)}
            placeholder="0x..."
            className="font-mono text-xs"
            autoComplete="off"
          />
          <div className="text-[11px] text-danger mt-1">Double-check. Blockchain transactions cannot be reversed.</div>
        </Field>
        <Field label="Tag / Memo (optional)" hint="Required for some networks like XRP, Stellar, Cosmos">
          <Input
            value={values.tag ?? ""}
            onChange={(e) => set("tag", e.target.value)}
            placeholder=""
            className="font-mono text-xs"
          />
        </Field>
      </div>
    );
  }

  if (type === "BANK_WIRE") {
    return (
      <div className="space-y-3">
        <Field label="Account holder name" required>
          <Input value={values.holderName ?? ""} onChange={(e) => set("holderName", e.target.value)} placeholder="Full legal name" />
        </Field>
        <Field label="Bank name" required>
          <Input value={values.bankName ?? ""} onChange={(e) => set("bankName", e.target.value)} placeholder="HSBC" />
        </Field>
        <Field label="Account number / IBAN" required>
          <Input value={values.accountNumber ?? ""} onChange={(e) => set("accountNumber", e.target.value)} className="font-mono text-xs" />
        </Field>
        <Field label="SWIFT / BIC" required>
          <Input value={values.swiftBic ?? ""} onChange={(e) => set("swiftBic", e.target.value)} className="font-mono text-xs" />
        </Field>
        <Field label="Bank country" required>
          <Input value={values.bankCountry ?? ""} onChange={(e) => set("bankCountry", e.target.value)} placeholder="United Kingdom" />
        </Field>
        <Field label="Holder address" required>
          <Textarea value={values.holderAddress ?? ""} onChange={(e) => set("holderAddress", e.target.value)} rows={2} placeholder="Street, City, Postcode, Country" />
        </Field>
      </div>
    );
  }

  if (type === "ACH") {
    return (
      <div className="space-y-3">
        <Field label="Account holder name" required>
          <Input value={values.holderName ?? ""} onChange={(e) => set("holderName", e.target.value)} />
        </Field>
        <Field label="Routing number" required>
          <Input value={values.routingNumber ?? ""} onChange={(e) => set("routingNumber", e.target.value)} className="font-mono" inputMode="numeric" maxLength={9} />
        </Field>
        <Field label="Account number" required>
          <Input value={values.accountNumber ?? ""} onChange={(e) => set("accountNumber", e.target.value)} className="font-mono" inputMode="numeric" />
        </Field>
        <Field label="Account type" required>
          <Select value={values.accountType ?? ""} onValueChange={(v) => set("accountType", v)}>
            <SelectTrigger><SelectValue placeholder="Checking or Savings" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="checking">Checking</SelectItem>
              <SelectItem value="savings">Savings</SelectItem>
            </SelectContent>
          </Select>
        </Field>
      </div>
    );
  }

  if (type === "SEPA_INTERNATIONAL") {
    return (
      <div className="space-y-3">
        <Field label="Account holder name" required>
          <Input value={values.holderName ?? ""} onChange={(e) => set("holderName", e.target.value)} />
        </Field>
        <Field label="IBAN" required>
          <Input value={values.iban ?? ""} onChange={(e) => set("iban", e.target.value.toUpperCase())} className="font-mono text-xs" placeholder="DE89 3704 0044 0532 0130 00" />
        </Field>
        <Field label="BIC" required>
          <Input value={values.bic ?? ""} onChange={(e) => set("bic", e.target.value.toUpperCase())} className="font-mono text-xs" />
        </Field>
        <Field label="Country" required>
          <Input value={values.holderCountry ?? ""} onChange={(e) => set("holderCountry", e.target.value)} placeholder="Germany" />
        </Field>
        <Field label="Holder address" required>
          <Textarea value={values.holderAddress ?? ""} onChange={(e) => set("holderAddress", e.target.value)} rows={2} />
        </Field>
      </div>
    );
  }

  if (type === "ONLINE_PAYMENT") {
    return (
      <div className="space-y-3">
        <Field label="Provider" required>
          <Select value={values.provider ?? ""} onValueChange={(v) => set("provider", v)}>
            <SelectTrigger><SelectValue placeholder="Select provider" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="PayPal">PayPal</SelectItem>
              <SelectItem value="Wise">Wise</SelectItem>
              <SelectItem value="Revolut">Revolut</SelectItem>
              <SelectItem value="Cash App">Cash App</SelectItem>
              <SelectItem value="Zelle">Zelle</SelectItem>
              <SelectItem value="Venmo">Venmo</SelectItem>
              <SelectItem value="Other">Other (describe in notes)</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Field label="Identifier" required hint="Email, phone, username, or tag — whatever they use">
          <Input value={values.identifier ?? ""} onChange={(e) => set("identifier", e.target.value)} className="font-mono text-xs" />
        </Field>
        <Field label="Notes (optional)">
          <Textarea value={values.notes ?? ""} onChange={(e) => set("notes", e.target.value)} rows={2} />
        </Field>
      </div>
    );
  }

  return null;
}

function Field({ label, hint, required, children }: {
  label: string; hint?: string; required?: boolean; children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground block">
        {label}{required && <span className="text-danger ml-0.5">*</span>}
      </label>
      {children}
      {hint && <div className="text-[11px] text-muted-foreground">{hint}</div>}
    </div>
  );
}

function isDestinationValid(type: DestType, d: Record<string, string>): boolean {
  const required: Record<DestType, string[]> = {
    INTERNAL_USER:      ["recipientEmail"],
    CRYPTO_WALLET:      ["network", "address"],
    BANK_WIRE:          ["holderName", "bankName", "accountNumber", "swiftBic", "bankCountry", "holderAddress"],
    ACH:                ["holderName", "routingNumber", "accountNumber", "accountType"],
    SEPA_INTERNATIONAL: ["holderName", "iban", "bic", "holderCountry", "holderAddress"],
    ONLINE_PAYMENT:     ["provider", "identifier"],
  };
  return required[type].every((k) => d[k] !== undefined && d[k].trim().length > 0);
}

function truncateMiddle(s: string, start: number, end: number): string {
  if (!s || s.length <= start + end + 3) return s;
  return `${s.slice(0, start)}…${s.slice(-end)}`;
}

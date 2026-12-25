import { useState, useMemo, useEffect } from "react";
import { useLocation } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft, ArrowRight, X, Check, Loader2, User, Bitcoin, Landmark,
  Banknote, Globe, Smartphone, Wallet as WalletIcon, AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetMe,
  useGetDashboardSummary,
  useCreateTransfer,
  getListMyTransfersQueryKey,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { MoneyDisplay } from "@/components/shared/MoneyDisplay";
import { CurrencyBadge } from "@/components/shared/CurrencyBadge";
import { methodByDest } from "@/components/withdraw/WithdrawParts";

type DestType = "INTERNAL_USER" | "CRYPTO_WALLET" | "BANK_WIRE" | "ACH" | "SEPA_INTERNATIONAL" | "ONLINE_PAYMENT";

const DEST_TYPES: {
  value: DestType; label: string; sub: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  featured?: boolean;
}[] = [
  { value: "INTERNAL_USER",      label: "Vorta user",     sub: "Instant, no fee",           icon: User,       featured: true },
  { value: "CRYPTO_WALLET",      label: "Crypto wallet",  sub: "External on-chain address", icon: Bitcoin },
  { value: "BANK_WIRE",          label: "Bank wire",      sub: "Domestic or international", icon: Landmark },
  { value: "ACH",                label: "ACH transfer",   sub: "US only",                   icon: Banknote },
  { value: "SEPA_INTERNATIONAL", label: "SEPA / SWIFT",   sub: "European IBAN, worldwide",  icon: Globe },
  { value: "ONLINE_PAYMENT",     label: "Online wallet",  sub: "PayPal, Wise, Revolut...",  icon: Smartphone },
];

const STEPS = ["Source", "Amount", "Destination", "Details", "Review"] as const;

// `presetDest` is set when this runs as a withdrawal (/withdraw/bank-wire etc.):
// the destination is already chosen, so its step is skipped and "back" leads to /withdraw.
export default function TransferWizard({ presetDest }: { presetDest?: DestType } = {}) {
  const withdrawing = !!presetDest;
  const home = withdrawing ? "/withdraw" : "/dashboard";
  const [, setLocation] = useLocation();
  const qc = useQueryClient();
  const { data: me } = useGetMe();
  const { data: summary } = useGetDashboardSummary();
  const createMut = useCreateTransfer();

  const wallets = summary?.wallets ?? [];
  // With one account (always, once Vorta is USD-only) there is nothing to pick:
  // the transfer starts at the amount.
  const fundedWallets = wallets.filter((w) => parseFloat(w.balance) > 0);
  const singleAccount = summary?.overview
    ? summary.overview.usdAccounting || fundedWallets.length <= 1
    : false;
  const onlyCurrency = summary?.overview?.usdAccounting
    ? "USD"
    : (fundedWallets[0]?.currency ?? summary?.overview?.currency ?? "");

  const [step, setStep] = useState(0);
  const [sourceCurrency, setSourceCurrency] = useState<string>("");
  const [amount, setAmount] = useState<string>("");
  const [destType, setDestType] = useState<DestType | "">(presetDest ?? "");

  // Destination detail fields (union across all destination types)
  const [recipientUsername, setRecipientUsername] = useState("");
  const [cryptoAddress, setCryptoAddress] = useState("");
  const [cryptoNetwork, setCryptoNetwork] = useState("");
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [routingOrSwift, setRoutingOrSwift] = useState("");
  const [iban, setIban] = useState("");
  const [beneficiaryName, setBeneficiaryName] = useState("");
  const [onlineProvider, setOnlineProvider] = useState("");
  const [onlineIdentifier, setOnlineIdentifier] = useState("");
  const [note, setNote] = useState("");

  const sourceWallet = wallets.find((w) => w.currency === sourceCurrency);
  const sourceBalance = parseFloat(sourceWallet?.balance ?? "0");
  const amountNum = parseFloat(amount || "0");

  const stepValid = useMemo(() => {
    if (step === 0) return !!sourceCurrency && sourceBalance > 0;
    if (step === 1) return amountNum > 0 && amountNum <= sourceBalance;
    if (step === 2) return !!destType;
    if (step === 3) {
      if (destType === "INTERNAL_USER") return recipientUsername.trim().length >= 3;
      if (destType === "CRYPTO_WALLET") return cryptoAddress.trim().length >= 8 && !!cryptoNetwork.trim();
      if (destType === "BANK_WIRE" || destType === "ACH") return !!bankName && !!accountNumber && !!routingOrSwift && !!beneficiaryName;
      if (destType === "SEPA_INTERNATIONAL") return !!iban && !!beneficiaryName;
      if (destType === "ONLINE_PAYMENT") return !!onlineProvider && !!onlineIdentifier;
      return false;
    }
    return true;
  }, [step, sourceCurrency, sourceBalance, amountNum, destType, recipientUsername, cryptoAddress, cryptoNetwork, bankName, accountNumber, routingOrSwift, iban, beneficiaryName, onlineProvider, onlineIdentifier]);

  useEffect(() => {
    if (singleAccount && step === 0 && !sourceCurrency && onlyCurrency) {
      setSourceCurrency(onlyCurrency);
      setStep(1);
    }
  }, [singleAccount, step, sourceCurrency, onlyCurrency]);

  const goBack = () => {
    if (step === 0 || (singleAccount && step === 1)) setLocation(home);
    else if (withdrawing && step === 3) setStep(1);
    else setStep(step - 1);
  };

  const goNext = () => {
    if (withdrawing && step === 1) setStep(3);
    else if (step < STEPS.length - 1) setStep(step + 1);
    else submit();
  };

  const buildDestinationDetails = (): Record<string, string> => {
    switch (destType) {
      case "INTERNAL_USER":
        return { recipientUsername: recipientUsername.trim() };
      case "CRYPTO_WALLET":
        return { address: cryptoAddress.trim(), network: cryptoNetwork.trim() };
      case "BANK_WIRE":
      case "ACH":
        return { bankName, accountNumber, routingOrSwift, beneficiaryName };
      case "SEPA_INTERNATIONAL":
        return { iban, beneficiaryName };
      case "ONLINE_PAYMENT":
        return { provider: onlineProvider, identifier: onlineIdentifier };
      default:
        return {};
    }
  };

  const submit = () => {
    createMut.mutate(
      {
        data: {
          sourceCurrency,
          sourceAmount: amount,
          destinationType: destType as DestType,
          destinationDetails: buildDestinationDetails() as unknown as Record<string, unknown>,
          userMemo: note.trim() || null,
        },
      },
      {
        onSuccess: (res) => {
          qc.invalidateQueries({ queryKey: getListMyTransfersQueryKey() });
          toast.success(withdrawing ? "Withdrawal submitted for review" : "Transfer submitted");
          setLocation(`/transfers/${res.id}`);
        },
        onError: (err: unknown) => {
          const msg = err instanceof Error ? err.message : "Could not create transfer";
          toast.error(msg);
        },
      }
    );
  };

  const isKycOk = me?.kycStatus === "APPROVED";

  return (
    <div className="page-enter -mx-4 md:-mx-8 lg:-mx-10 -my-4 md:-my-8 lg:-my-10 min-h-[calc(100dvh-3.5rem)] md:min-h-[calc(100dvh-2rem)] flex flex-col bg-background">
      {/* Header */}
      <div className="shrink-0 border-b border-border/40 bg-background/95 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-lg mx-auto px-4 h-14 flex items-center justify-between">
          <button
            onClick={goBack}
            className="w-9 h-9 rounded-full flex items-center justify-center text-muted-foreground hover:bg-muted/60 hover:text-foreground transition-colors"
            aria-label="Back"
          >
            <ArrowLeft className="w-4 h-4" strokeWidth={2} />
          </button>
          <div className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground font-medium">
            {withdrawing ? `Withdraw · ${methodByDest(presetDest!)?.title ?? ""}` : "New transfer"}
          </div>
          <button
            onClick={() => setLocation(home)}
            className="w-9 h-9 rounded-full flex items-center justify-center text-muted-foreground hover:bg-muted/60 hover:text-foreground transition-colors"
            aria-label="Exit"
          >
            <X className="w-4 h-4" strokeWidth={2} />
          </button>
        </div>
        <ProgressDots step={step} total={STEPS.length} />
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-lg mx-auto px-5 py-8 sm:py-10">
          {!isKycOk ? (
            <KycGate />
          ) : (
            <AnimatePresence mode="wait">
              <motion.div
                key={step}
                initial={{ opacity: 0, x: 40 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -40 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              >
                {step === 0 && (
                  <SourceStep
                    wallets={wallets}
                    selected={sourceCurrency}
                    onSelect={(c) => { setSourceCurrency(c); setStep(1); }}
                  />
                )}
                {step === 1 && (
                  <AmountStep
                    currency={sourceCurrency}
                    balance={sourceBalance}
                    amount={amount}
                    setAmount={setAmount}
                  />
                )}
                {step === 2 && (
                  <DestStep
                    selected={destType}
                    onSelect={(t) => { setDestType(t); setStep(3); }}
                  />
                )}
                {step === 3 && (
                  <DetailsStep
                    destType={destType as DestType}
                    fields={{
                      recipientUsername, setRecipientUsername,
                      cryptoAddress, setCryptoAddress,
                      cryptoNetwork, setCryptoNetwork,
                      bankName, setBankName,
                      accountNumber, setAccountNumber,
                      routingOrSwift, setRoutingOrSwift,
                      iban, setIban,
                      beneficiaryName, setBeneficiaryName,
                      onlineProvider, setOnlineProvider,
                      onlineIdentifier, setOnlineIdentifier,
                      note, setNote,
                    }}
                  />
                )}
                {step === 4 && (
                  <ReviewStep
                    amount={amount}
                    sourceCurrency={sourceCurrency}
                    destType={destType as DestType}
                    details={buildDestinationDetails()}
                    note={note}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          )}
        </div>
      </div>

      {/* Bottom CTA */}
      {isKycOk && step !== 0 && step !== 2 && (
        <div className="shrink-0 border-t border-border/40 backdrop-blur-md bg-background/85 sticky bottom-16 md:bottom-0 z-30">
          <div className="max-w-lg mx-auto px-5 py-4" style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 1rem)" }}>
            <Button
              onClick={goNext}
              disabled={!stepValid || createMut.isPending}
              className="w-full h-12 text-[14px] font-medium"
            >
              {createMut.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : step === STEPS.length - 1 ? (
                <>{withdrawing ? "Submit withdrawal" : "Send transfer"} <ArrowRight className="w-4 h-4 ml-1.5" strokeWidth={2} /></>
              ) : (
                <>Continue <ArrowRight className="w-4 h-4 ml-1.5" strokeWidth={2} /></>
              )}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/* =============================================================
   PROGRESS DOTS
   ============================================================= */
function ProgressDots({ step, total }: { step: number; total: number }) {
  return (
    <div className="max-w-lg mx-auto px-4 pb-3 flex items-center gap-1.5">
      {Array.from({ length: total }).map((_, i) => (
        <div
          key={i}
          className={cn(
            "flex-1 h-[3px] rounded-full transition-all duration-300",
            i < step ? "bg-primary" : i === step ? "bg-primary" : "bg-border/60"
          )}
        />
      ))}
    </div>
  );
}

/* =============================================================
   KYC GATE
   ============================================================= */
function KycGate() {
  const [, setLocation] = useLocation();
  return (
    <div className="text-center py-12">
      <div className="w-14 h-14 rounded-full bg-warning/10 border border-warning/30 flex items-center justify-center mx-auto mb-5">
        <AlertTriangle className="w-6 h-6 text-warning" strokeWidth={1.75} />
      </div>
      <h2 className="text-[20px] font-semibold text-foreground mb-2">Complete KYC first</h2>
      <p className="text-[13.5px] text-muted-foreground max-w-[300px] mx-auto mb-6 leading-relaxed">
        Identity verification is required before you can move money out of Vorta.
      </p>
      <Button onClick={() => setLocation("/kyc")} className="h-11 px-6">
        Start KYC <ArrowRight className="w-4 h-4 ml-1.5" strokeWidth={2} />
      </Button>
    </div>
  );
}

/* =============================================================
   STEP 1 — SOURCE WALLET
   ============================================================= */
function SourceStep({ wallets, selected, onSelect }: {
  wallets: { id: string; currency: string; balance: string; lockedBalance: string }[];
  selected: string;
  onSelect: (currency: string) => void;
}) {
  return (
    <div>
      <StepTitle title="From which wallet?" sub="Choose which balance to draw the transfer from." />
      <div className="space-y-2.5">
        {wallets.map((w) => {
          const bal = parseFloat(w.balance);
          const disabled = bal <= 0;
          return (
            <button
              key={w.id}
              onClick={() => !disabled && onSelect(w.currency)}
              disabled={disabled}
              data-currency={w.currency}
              className={cn(
                "w-full flex items-center gap-4 p-4 rounded-xl border transition-all text-left surface-tinted",
                disabled
                  ? "opacity-40 cursor-not-allowed border-border/40"
                  : "border-border/60 hover:border-primary/50 active:bg-muted/60",
                selected === w.currency && "border-primary/70 bg-primary/5",
              )}
            >
              <CurrencyBadge currency={w.currency} />
              <div className="flex-1 min-w-0">
                <div className="text-[14px] font-semibold text-foreground">{w.currency}</div>
                <div className="text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground/80">
                  {disabled ? "No balance" : "Available"}
                </div>
              </div>
              <div className="text-right">
                <MoneyDisplay value={w.balance} currency={w.currency} size="md" />
              </div>
            </button>
          );
        })}
        {wallets.length === 0 && (
          <div className="text-center py-10 text-[13px] text-muted-foreground">
            No wallets found. Try refreshing.
          </div>
        )}
      </div>
    </div>
  );
}

/* =============================================================
   STEP 2 — AMOUNT
   ============================================================= */
function AmountStep({ currency, balance, amount, setAmount }: {
  currency: string; balance: number; amount: string; setAmount: (v: string) => void;
}) {
  const amtNum = parseFloat(amount || "0");
  const overBalance = amtNum > balance;

  return (
    <div>
      <StepTitle title="How much?" sub={`Available: ${balance.toFixed(2)} ${currency}`} />
      <div className="mt-8 flex flex-col items-center">
        <div className="relative flex items-baseline gap-2">
          <span className="text-[36px] font-semibold text-muted-foreground">{currency === "USDT" || currency === "USD" ? "$" : currency === "EUR" ? "€" : "£"}</span>
          <input
            type="text"
            inputMode="decimal"
            value={amount}
            onChange={(e) => {
              const v = e.target.value.replace(/[^0-9.]/g, "");
              const parts = v.split(".");
              if (parts.length > 2) return;
              if (parts[1] && parts[1].length > 2) return;
              setAmount(v);
            }}
            placeholder="0.00"
            className={cn(
              "bg-transparent border-none outline-none font-mono font-semibold text-[56px] sm:text-[64px] w-[280px] text-center tracking-tight",
              overBalance ? "text-danger" : "text-foreground",
              "placeholder:text-muted-foreground/30"
            )}
            autoFocus
          />
        </div>
        <div className="mt-4 flex items-center gap-2">
          <button
            onClick={() => setAmount(balance.toFixed(2))}
            className="text-[11px] uppercase tracking-[0.15em] font-medium text-primary bg-primary/10 border border-primary/30 rounded-full px-3 py-1 hover:bg-primary/15 transition-colors"
          >
            Use max
          </button>
          {[25, 50, 75].map((pct) => (
            <button
              key={pct}
              onClick={() => setAmount(((balance * pct) / 100).toFixed(2))}
              className="text-[11px] uppercase tracking-[0.15em] font-medium text-muted-foreground bg-muted/40 border border-border/50 rounded-full px-3 py-1 hover:bg-muted/60 hover:text-foreground transition-colors"
            >
              {pct}%
            </button>
          ))}
        </div>
        {overBalance && (
          <p className="mt-4 text-[12px] text-danger">Amount exceeds available balance.</p>
        )}
      </div>
    </div>
  );
}

/* =============================================================
   STEP 3 — DESTINATION TYPE
   ============================================================= */
function DestStep({ selected, onSelect }: { selected: DestType | ""; onSelect: (t: DestType) => void }) {
  return (
    <div>
      <StepTitle title="Send to..." sub="Pick where the money is going." />
      <div className="space-y-2.5">
        {DEST_TYPES.map((dt) => {
          const Icon = dt.icon;
          const isSelected = selected === dt.value;
          return (
            <button
              key={dt.value}
              onClick={() => onSelect(dt.value)}
              className={cn(
                "w-full flex items-center gap-3.5 p-4 rounded-xl border transition-all text-left",
                isSelected
                  ? "border-primary/70 bg-primary/5"
                  : "border-border/60 hover:border-primary/40 hover:bg-muted/30",
              )}
            >
              <div className={cn(
                "w-10 h-10 rounded-lg flex items-center justify-center shrink-0",
                dt.featured ? "bg-primary/15 text-primary border border-primary/25" : "bg-muted/50 text-foreground",
              )}>
                <Icon className="w-[18px] h-[18px]" strokeWidth={1.75} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[14px] font-semibold text-foreground flex items-center gap-2">
                  {dt.label}
                  {dt.featured && (
                    <span className="text-[9px] uppercase tracking-[0.12em] text-primary bg-primary/10 border border-primary/30 rounded-full px-1.5 py-0.5 font-medium">
                      Instant
                    </span>
                  )}
                </div>
                <div className="text-[12px] text-muted-foreground mt-0.5">{dt.sub}</div>
              </div>
              <ArrowRight className="w-4 h-4 text-muted-foreground/60 shrink-0" strokeWidth={2} />
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* =============================================================
   STEP 4 — DETAILS (varies by dest type)
   ============================================================= */
type DetailsFields = {
  recipientUsername: string; setRecipientUsername: (v: string) => void;
  cryptoAddress: string; setCryptoAddress: (v: string) => void;
  cryptoNetwork: string; setCryptoNetwork: (v: string) => void;
  bankName: string; setBankName: (v: string) => void;
  accountNumber: string; setAccountNumber: (v: string) => void;
  routingOrSwift: string; setRoutingOrSwift: (v: string) => void;
  iban: string; setIban: (v: string) => void;
  beneficiaryName: string; setBeneficiaryName: (v: string) => void;
  onlineProvider: string; setOnlineProvider: (v: string) => void;
  onlineIdentifier: string; setOnlineIdentifier: (v: string) => void;
  note: string; setNote: (v: string) => void;
};

function DetailsStep({ destType, fields }: { destType: DestType; fields: DetailsFields }) {
  const dt = DEST_TYPES.find((x) => x.value === destType)!;
  return (
    <div>
      <StepTitle title={`${dt.label} details`} sub={dt.sub} />
      <div className="space-y-4">
        {destType === "INTERNAL_USER" && (
          <Field label="Username or email" placeholder="e.g. adalovelace or ada@example.com" value={fields.recipientUsername} onChange={fields.setRecipientUsername} />
        )}
        {destType === "CRYPTO_WALLET" && (
          <>
            <Field label="Wallet address" placeholder="0x... or bc1..." value={fields.cryptoAddress} onChange={fields.setCryptoAddress} mono />
            <Field label="Network" placeholder="e.g. TRC20, ERC20, BTC" value={fields.cryptoNetwork} onChange={fields.setCryptoNetwork} />
          </>
        )}
        {(destType === "BANK_WIRE" || destType === "ACH") && (
          <>
            <Field label="Beneficiary name" placeholder="Full legal name" value={fields.beneficiaryName} onChange={fields.setBeneficiaryName} />
            <Field label="Bank name" placeholder="e.g. Chase, HSBC" value={fields.bankName} onChange={fields.setBankName} />
            <Field label="Account number" placeholder="Account number" value={fields.accountNumber} onChange={fields.setAccountNumber} mono />
            <Field
              label={destType === "ACH" ? "ABA routing number" : "SWIFT / BIC"}
              placeholder={destType === "ACH" ? "9 digits" : "8 or 11 characters"}
              value={fields.routingOrSwift} onChange={fields.setRoutingOrSwift} mono
            />
          </>
        )}
        {destType === "SEPA_INTERNATIONAL" && (
          <>
            <Field label="Beneficiary name" placeholder="Full legal name" value={fields.beneficiaryName} onChange={fields.setBeneficiaryName} />
            <Field label="IBAN" placeholder="GB29 NWBK 6016 1331 9268 19" value={fields.iban} onChange={fields.setIban} mono />
          </>
        )}
        {destType === "ONLINE_PAYMENT" && (
          <>
            <Field label="Provider" placeholder="PayPal / Wise / Revolut / Zelle" value={fields.onlineProvider} onChange={fields.setOnlineProvider} />
            <Field label="Identifier" placeholder="Email, phone, or @tag" value={fields.onlineIdentifier} onChange={fields.setOnlineIdentifier} />
          </>
        )}
        <div>
          <label className="text-[11px] font-medium text-foreground/85 tracking-tight">Note (optional)</label>
          <Textarea
            value={fields.note}
            onChange={(e) => fields.setNote(e.target.value)}
            placeholder="Add a memo the recipient will see"
            className="bg-background/50 min-h-[70px] mt-1.5"
          />
        </div>
      </div>
    </div>
  );
}

function Field({ label, placeholder, value, onChange, mono = false }: {
  label: string; placeholder: string; value: string; onChange: (v: string) => void; mono?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-[11px] font-medium text-foreground/85 tracking-tight">{label}</label>
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={cn("bg-background/50 h-11", mono && "font-mono")}
      />
    </div>
  );
}

/* =============================================================
   STEP 5 — REVIEW
   ============================================================= */
function ReviewStep({ amount, sourceCurrency, destType, details, note }: {
  amount: string; sourceCurrency: string; destType: DestType;
  details: Record<string, string>; note: string;
}) {
  const dt = DEST_TYPES.find((x) => x.value === destType)!;
  const detailRows = Object.entries(details).filter(([, v]) => v);

  return (
    <div>
      <StepTitle title="Review & confirm" sub="Double-check the details before sending." />
      <div className="rounded-2xl border border-border/60 bg-card/50 backdrop-blur-sm p-5 sm:p-6 space-y-5">
        <div className="text-center pb-5 border-b border-border/40">
          <div className="text-[10.5px] uppercase tracking-[0.2em] text-muted-foreground font-medium mb-2">You send</div>
          <div className="font-mono text-[36px] font-semibold text-foreground tracking-tight leading-none">
            {sourceCurrency === "USDT" || sourceCurrency === "USD" ? "$" : sourceCurrency === "EUR" ? "€" : "£"}{parseFloat(amount || "0").toFixed(2)}
          </div>
          <div className="text-[11px] text-muted-foreground mt-2">from {sourceCurrency} wallet</div>
        </div>

        <div>
          <div className="text-[10.5px] uppercase tracking-[0.15em] text-muted-foreground font-medium mb-3">Destination</div>
          <div className="flex items-center gap-3 mb-3">
            <div className="w-8 h-8 rounded-lg bg-muted/50 flex items-center justify-center">
              <dt.icon className="w-4 h-4 text-foreground" strokeWidth={1.75} />
            </div>
            <div className="text-[13px] font-medium text-foreground">{dt.label}</div>
          </div>
          <div className="space-y-1.5">
            {detailRows.map(([k, v]) => (
              <div key={k} className="flex items-start justify-between gap-3 text-[12px]">
                <span className="text-muted-foreground capitalize">{k.replace(/([A-Z])/g, " $1").trim()}</span>
                <span className="text-foreground font-medium text-right break-all">{v}</span>
              </div>
            ))}
          </div>
        </div>

        {note && (
          <div className="pt-4 border-t border-border/40">
            <div className="text-[10.5px] uppercase tracking-[0.15em] text-muted-foreground font-medium mb-2">Note</div>
            <p className="text-[12.5px] text-foreground/85 leading-relaxed">{note}</p>
          </div>
        )}

        <div className="pt-4 border-t border-border/40 space-y-2 text-[12px]">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Estimated fee</span>
            <span className="text-foreground font-medium">Calculated at review by team</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Arrival</span>
            <span className="text-foreground font-medium">
              {destType === "INTERNAL_USER" ? "Instant" : "1-3 business days"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* =============================================================
   STEP TITLE
   ============================================================= */
function StepTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="mb-6 sm:mb-7">
      <h1 className="text-[22px] sm:text-[26px] font-semibold tracking-tight text-foreground">{title}</h1>
      {sub && <p className="text-[13px] text-muted-foreground mt-1.5">{sub}</p>}
    </div>
  );
}

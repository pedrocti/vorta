import { useState } from "react";
import { Link, useLocation } from "wouter";
import { ArrowLeft, Loader2, Zap, Wifi, Droplets, Tv, Smartphone, Home, Receipt, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { useCreateConciergeRequest } from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { surface } from "@/components/home/HomeParts";
import { cn } from "@/lib/utils";

// Bills are paid by the concierge team on the user's behalf: the user sends the
// bill, gets a quote, accepts it, and the amount is held until it's paid.
const BILL_TYPES = [
  { value: "Electricity", icon: Zap },
  { value: "Internet", icon: Wifi },
  { value: "Water", icon: Droplets },
  { value: "TV subscription", icon: Tv },
  { value: "Phone / airtime", icon: Smartphone },
  { value: "Rent", icon: Home },
  { value: "Other", icon: Receipt },
];

export default function Bills() {
  const [, setLocation] = useLocation();
  const createMut = useCreateConciergeRequest();
  const [billType, setBillType] = useState("Electricity");
  const [provider, setProvider] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");

  const amountOk = amount.trim() === "" || /^\d{1,10}(\.\d{1,2})?$/.test(amount.trim());
  const ready = provider.trim().length >= 2 && accountNumber.trim().length >= 3 && amountOk;

  const submit = () => {
    if (!ready) return;
    createMut.mutate({
      data: {
        category: "BILL_PAYMENT",
        title: `${billType} · ${provider.trim()}`,
        details: {
          billType,
          provider: provider.trim(),
          accountNumber: accountNumber.trim(),
          amount: amount.trim() ? `$${amount.trim()}` : "",
          notes: notes.trim(),
        },
        estimatedBudget: amount.trim() || undefined,
      },
    }, {
      onSuccess: (r) => {
        toast.success("Bill received. We'll send you a quote shortly.");
        setLocation(`/concierge/${r.id}`);
      },
      onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Couldn't send the bill. Try again."),
    });
  };

  return (
    <div className="page-enter max-w-2xl mx-auto space-y-6">
      <header className="grid grid-cols-[40px_1fr_40px] items-center">
        <Link href="/dashboard" aria-label="Back to home" className="w-10 h-10 -ml-2 flex items-center justify-center text-foreground hover:text-primary">
          <ArrowLeft className="w-6 h-6" strokeWidth={1.8} />
        </Link>
        <h1 className="text-center text-[19px] font-semibold tracking-[-0.02em] text-foreground">Pay Bills</h1>
      </header>

      <section className="space-y-3">
        <div className="text-[13px] text-muted-foreground px-1">What are you paying?</div>
        <div className="grid grid-cols-4 gap-2.5">
          {BILL_TYPES.map((b) => (
            <button key={b.value} type="button" onClick={() => setBillType(b.value)} aria-pressed={billType === b.value}
              className={cn(
                "h-[84px] rounded-[18px] flex flex-col items-center justify-center gap-2 px-1 text-center transition-colors",
                billType === b.value
                  ? "bg-[linear-gradient(135deg,#f8cd74,#eaa935)] text-[#1d180d]"
                  : "border border-white/[0.07] bg-[linear-gradient(160deg,hsl(220_9%_14%),hsl(222_9%_10%))] text-foreground hover:border-white/[0.14]",
              )}>
              <b.icon className="w-5 h-5" strokeWidth={1.8} />
              <span className="text-[11.5px] font-medium leading-tight">{b.value}</span>
            </button>
          ))}
        </div>
      </section>

      <section className={cn(surface, "p-5 sm:p-6 space-y-4")}>
        <Field label="Provider">
          <Input value={provider} onChange={(e) => setProvider(e.target.value)} maxLength={120} placeholder="e.g. AEDC, Spectranet, DStv" />
        </Field>
        <Field label="Account, meter or customer number">
          <Input value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} maxLength={80} className="font-mono" />
        </Field>
        <Field label="Amount in USD (optional)">
          <Input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="Leave blank if you don't know" className="font-mono" />
          {!amountOk && <p className="text-[12px] text-danger mt-1.5">Use a number with at most 2 decimals, like 45.00</p>}
        </Field>
        <Field label="Notes (optional)">
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={500} placeholder="Due date, package name, anything that helps" />
        </Field>
        <Button onClick={submit} disabled={!ready || createMut.isPending} className="w-full h-12 rounded-full text-[15px] font-semibold">
          {createMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Get a quote"}
        </Button>
        <p className="flex items-start gap-2 text-[12px] text-muted-foreground">
          <ShieldCheck className="w-4 h-4 text-success shrink-0" />
          Nothing is charged now. You'll get a quote first, and the amount is only taken from your balance when you accept it.
        </p>
      </section>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="text-[12px] text-muted-foreground mb-1.5 block">{label}</label>
      {children}
    </div>
  );
}

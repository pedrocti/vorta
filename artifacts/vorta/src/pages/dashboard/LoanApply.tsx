import { useState } from "react";
import { Link, Redirect, useLocation, useParams } from "wouter";
import { CircleNotch } from "@phosphor-icons/react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { useApplyForLoan, getListMyLoanApplicationsQueryKey } from "@workspace/api-client-react";
import type { LoanApplicationInput } from "@workspace/api-client-react";
import { StepHeader } from "@/components/deposit/DepositParts";
import { surface } from "@/components/home/HomeParts";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EMPLOYMENT, INCOME, REVENUE, BIZ_YEARS, TERMS, LIMITS, usd, NO_FEE_NOTICE } from "@/components/loans/LoanParts";
import { cn } from "@/lib/utils";

function Pick({ id, label, value, onChange, options, placeholder = "Choose" }: {
  id: string; label: string; value: string; onChange: (v: string) => void; options: readonly (readonly [string, string])[]; placeholder?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-[12px]">{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} aria-label={label}><SelectValue placeholder={placeholder} /></SelectTrigger>
        <SelectContent>{options.map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  );
}

export default function LoanApply() {
  const { type } = useParams<{ type: string }>();
  const [, setLocation] = useLocation();
  const qc = useQueryClient();
  const applyMut = useApplyForLoan();
  const business = type === "business";
  const loanType = business ? "BUSINESS" : "PERSONAL";
  const limits = LIMITS[loanType];
  const [f, setF] = useState({
    amount: "", termMonths: "12", purpose: "", employmentStatus: "", monthlyIncomeBand: "",
    businessName: "", businessRegistration: "", businessYears: "", monthlyRevenueBand: "",
    preferredContact: "EMAIL", contactPhone: "", acceptTerms: false,
  });
  if (type !== "business" && type !== "personal") return <Redirect to="/loans" replace />;
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));

  const amount = Number(f.amount.replace(/,/g, ""));
  const problem =
    !f.amount || !Number.isFinite(amount) ? "Enter how much you'd like to borrow"
    : amount < limits.min || amount > limits.max ? `Enter an amount between ${usd(limits.min)} and ${usd(limits.max)}`
    : f.purpose.trim().length < 10 ? "Tell us in a few words what the loan is for"
    : !business && !f.employmentStatus ? "Choose your employment status"
    : !business && !f.monthlyIncomeBand ? "Choose your monthly income"
    : business && !f.businessName.trim() ? "Enter your business name"
    : business && !f.businessYears ? "Choose how long the business has been running"
    : business && !f.monthlyRevenueBand ? "Choose your monthly revenue"
    : f.preferredContact !== "EMAIL" && f.contactPhone.trim().length < 7 ? "Add a phone number so we can call or message you"
    : !f.acceptTerms ? "Please accept the loan application terms"
    : null;

  const submit = () => {
    if (problem) { toast.error(problem); return; }
    const data: LoanApplicationInput = {
      loanType, amount: String(amount), termMonths: Number(f.termMonths), purpose: f.purpose.trim(),
      preferredContact: f.preferredContact as LoanApplicationInput["preferredContact"], contactPhone: f.contactPhone.trim() || null,
      acceptTerms: true,
      ...(business
        ? { businessName: f.businessName.trim(), businessRegistration: f.businessRegistration.trim() || null, businessYears: f.businessYears, monthlyRevenueBand: f.monthlyRevenueBand }
        : { employmentStatus: f.employmentStatus, monthlyIncomeBand: f.monthlyIncomeBand }),
    };
    applyMut.mutate({ data }, {
      onSuccess: (app) => {
        qc.invalidateQueries({ queryKey: getListMyLoanApplicationsQueryKey() });
        setLocation(`/loans/${app.id}?submitted=1`);
      },
      onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Couldn't send your application"),
    });
  };

  const box = cn(surface, "p-5 space-y-4");
  return (
    <div className="max-w-xl mx-auto page-enter space-y-4">
      <StepHeader back="/loans" backLabel="Back to loans" title={business ? "Business loan" : "Personal loan"}
        sub="Takes about 2 minutes. Our team reviews every application and will contact you about the next step." />

      <section className={box} aria-label="The loan">
        <h2 className="text-[14px] font-semibold">The loan</h2>
        <div className="grid grid-cols-[1fr_150px] gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="ln-amount" className="text-[12px]">Amount (USD)</Label>
            <Input id="ln-amount" inputMode="decimal" value={f.amount} onChange={(e) => set("amount", e.target.value.replace(/[^\d.,]/g, ""))} placeholder={limits.min.toLocaleString("en-US")} className="font-mono" />
          </div>
          <Pick id="ln-term" label="Repay over" value={f.termMonths} onChange={(v) => set("termMonths", v)} options={TERMS.map((t) => [String(t), `${t} months`] as const)} />
        </div>
        <p className="text-[11.5px] text-muted-foreground -mt-2">{usd(limits.min)} to {usd(limits.max)}.</p>
        <div className="space-y-1.5">
          <Label htmlFor="ln-purpose" className="text-[12px]">What's the loan for?</Label>
          <Textarea id="ln-purpose" value={f.purpose} onChange={(e) => set("purpose", e.target.value)} className="min-h-[80px]"
            placeholder={business ? "e.g. Buying stock for a second branch" : "e.g. School fees, rent, a car repair"} />
        </div>
      </section>

      {business ? (
        <section className={box} aria-label="Your business">
          <h2 className="text-[14px] font-semibold">Your business</h2>
          <div className="space-y-1.5">
            <Label htmlFor="ln-bname" className="text-[12px]">Business name</Label>
            <Input id="ln-bname" value={f.businessName} onChange={(e) => set("businessName", e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ln-breg" className="text-[12px]">Registration number <span className="text-muted-foreground font-normal">(optional)</span></Label>
            <Input id="ln-breg" value={f.businessRegistration} onChange={(e) => set("businessRegistration", e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Pick id="ln-years" label="Running for" value={f.businessYears} onChange={(v) => set("businessYears", v)} options={BIZ_YEARS} />
            <Pick id="ln-rev" label="Monthly revenue" value={f.monthlyRevenueBand} onChange={(v) => set("monthlyRevenueBand", v)} options={REVENUE} />
          </div>
        </section>
      ) : (
        <section className={box} aria-label="About you">
          <h2 className="text-[14px] font-semibold">About you</h2>
          <div className="grid grid-cols-2 gap-3">
            <Pick id="ln-emp" label="Employment" value={f.employmentStatus} onChange={(v) => set("employmentStatus", v)} options={EMPLOYMENT} />
            <Pick id="ln-inc" label="Monthly income" value={f.monthlyIncomeBand} onChange={(v) => set("monthlyIncomeBand", v)} options={INCOME} />
          </div>
        </section>
      )}

      <section className={box} aria-label="How we contact you">
        <h2 className="text-[14px] font-semibold">How should we contact you?</h2>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Contact method">
          {([["EMAIL", "Email"], ["PHONE", "Phone call"], ["WHATSAPP", "WhatsApp"]] as const).map(([k, l]) => (
            <button key={k} type="button" role="radio" aria-checked={f.preferredContact === k} onClick={() => set("preferredContact", k)}
              className={cn("rounded-xl border px-3 py-2.5 text-[13px] font-medium transition-colors",
                f.preferredContact === k ? "border-primary/60 bg-primary/10 text-foreground" : "border-border/60 text-muted-foreground hover:text-foreground")}>{l}</button>
          ))}
        </div>
        {f.preferredContact !== "EMAIL" && (
          <div className="space-y-1.5">
            <Label htmlFor="ln-phone" className="text-[12px]">Phone number</Label>
            <Input id="ln-phone" type="tel" value={f.contactPhone} onChange={(e) => set("contactPhone", e.target.value)} placeholder="+1 512 555 0100" />
          </div>
        )}
      </section>

      <section className={cn(surface, "p-5 space-y-4")}>
        <label className="flex items-start gap-3 text-[13px] text-foreground cursor-pointer">
          <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[hsl(var(--primary))]" checked={f.acceptTerms} onChange={(e) => set("acceptTerms", e.target.checked)} />
          <span>I've read and accept the <Link href="/loans/terms" className="text-primary hover:underline">loan application terms</Link>. I understand my application is subject to approval and that Vorta will contact me about the next step.</span>
        </label>
        <p className="text-[11.5px] text-muted-foreground">{NO_FEE_NOTICE}</p>
        <Button className="w-full h-11 rounded-full font-semibold" onClick={submit} disabled={applyMut.isPending}>
          {applyMut.isPending ? <CircleNotch size={18} className="animate-spin" /> : "Submit application"}
        </Button>
        {problem && <p className="text-center text-[12px] text-muted-foreground">{problem}</p>}
      </section>
    </div>
  );
}

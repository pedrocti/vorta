import { useLocation } from "wouter";
import { toast } from "sonner";
import { Lightning, WifiHigh, Drop, Television, DeviceMobile, House, Receipt } from "@phosphor-icons/react";
import { useCreateConciergeRequest } from "@workspace/api-client-react";
import { Wizard, Field, Tiles, useDraft, inputClass, type WizardStep } from "@/components/concierge/ConciergeParts";

const BILL_TYPES = [
  { value: "Electricity", label: "Electricity", icon: Lightning },
  { value: "Internet", label: "Internet", icon: WifiHigh },
  { value: "Water", label: "Water", icon: Drop },
  { value: "TV subscription", label: "TV subscription", icon: Television },
  { value: "Phone / airtime", label: "Phone or airtime", icon: DeviceMobile },
  { value: "Rent", label: "Rent", icon: House },
  { value: "Other", label: "Other", icon: Receipt },
] as const;

const amountOk = (a: string) => a.trim() === "" || /^\d{1,10}(\.\d{1,2})?$/.test(a.trim());

export default function Bills() {
  const [, setLocation] = useLocation();
  const createMut = useCreateConciergeRequest();
  const [d, set, clear] = useDraft("bills", { billType: "", provider: "", accountNumber: "", amount: "", notes: "" });

  const steps: WizardStep[] = [
    {
      id: "type", title: "What are you paying?", sub: "Pick the kind of bill.",
      check: () => (!d.billType ? "Choose a bill type to continue." : null),
      content: <Tiles label="Bill type" options={BILL_TYPES} value={d.billType as never} onChange={(v) => set({ billType: v })} columns={3} />,
    },
    {
      id: "account", title: "Who do you pay?", sub: "Exactly as it appears on your bill.",
      check: () => (d.provider.trim().length < 2 ? "Add the company you pay." : d.accountNumber.trim().length < 3 ? "Add your account, meter or customer number." : null),
      content: (
        <>
          <Field label="Company">
            <input className={inputClass} value={d.provider} onChange={(e) => set({ provider: e.target.value })} maxLength={120} placeholder="Your electricity, internet or TV company" />
          </Field>
          <Field label="Account, meter or customer number" hint="We use this to pay the right account. Double-check it.">
            <input className={`${inputClass} font-mono`} value={d.accountNumber} onChange={(e) => set({ accountNumber: e.target.value })} maxLength={80} />
          </Field>
        </>
      ),
    },
    {
      id: "amount", title: "How much is it?", sub: "Leave the amount blank if you're not sure. We'll check it for you.",
      check: () => (!amountOk(d.amount) ? "Use a number with up to 2 decimals, like 45.00" : null),
      content: (
        <>
          <Field label="Amount in USD" optional>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground text-[15px]">$</span>
              <input className={`${inputClass} pl-8 font-mono`} value={d.amount} onChange={(e) => set({ amount: e.target.value })} inputMode="decimal" placeholder="0.00" />
            </div>
          </Field>
          <Field label="Notes" optional>
            <input className={inputClass} value={d.notes} onChange={(e) => set({ notes: e.target.value })} maxLength={500} placeholder="Due date, package name, anything that helps" />
          </Field>
        </>
      ),
    },
  ];

  const submit = () => {
    createMut.mutate({
      data: {
        category: "BILL_PAYMENT",
        title: `${d.billType} · ${d.provider.trim()}`,
        details: {
          billType: d.billType, provider: d.provider.trim(), accountNumber: d.accountNumber.trim(),
          amount: d.amount.trim() ? `$${d.amount.trim()}` : "", notes: d.notes.trim(),
        },
        estimatedBudget: d.amount.trim() || undefined,
      },
    }, {
      onSuccess: (r) => { clear(); setLocation(`/concierge/${r.id}?sent=1`); },
      onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Your bill didn't send. Please try again."),
    });
  };

  return (
    <Wizard service="BILL_PAYMENT" steps={steps} onSubmit={submit} submitting={createMut.isPending}
      review={[
        { label: "Bill", value: BILL_TYPES.find((b) => b.value === d.billType)?.label ?? "", step: 0 },
        { label: "Company", value: d.provider.trim(), step: 1 },
        { label: "Account", value: d.accountNumber.trim(), step: 1 },
        { label: "Amount", value: d.amount.trim() ? `$${d.amount.trim()}` : "We'll check it", step: 2 },
        { label: "Notes", value: d.notes.trim(), step: 2 },
      ]} />
  );
}

import { useState } from "react";
import { Wallet, Storefront, MagnifyingGlass, X } from "@phosphor-icons/react";
import { useGetAdminUsers } from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { PL_CURRENCIES, DURATION_UNITS, toMinutes, type DurationUnit } from "./PaymentLinkParts";

export type PaymentLinkFormValues = {
  title: string; description: string; amount: string; currency: string; method: "CRYPTO" | "MERCHANT";
  cryptoAsset: string; cryptoNetwork: string; cryptoAddress: string; merchantName: string; paymentDetails: string;
  clientName: string; clientEmail: string; userId: string; userLabel: string; conciergeRequestId: string;
  duration: string; unit: DurationUnit; changeDuration: boolean;
};

export const emptyForm = (): PaymentLinkFormValues => ({
  title: "", description: "", amount: "", currency: "USDT", method: "CRYPTO",
  cryptoAsset: "USDT", cryptoNetwork: "TRC20", cryptoAddress: "", merchantName: "", paymentDetails: "",
  clientName: "", clientEmail: "", userId: "", userLabel: "", conciergeRequestId: "",
  duration: "3", unit: "days", changeDuration: true,
});

// Returns a message for the first problem, or null when the form can be sent.
export function formProblem(v: PaymentLinkFormValues, editing: boolean): string | null {
  if (!v.title.trim()) return "Say what the payment is for";
  if (!/^\d{1,10}(\.\d{1,8})?$/.test(v.amount.trim()) || Number(v.amount) <= 0) return "Enter an amount, e.g. 250 or 99.50";
  if (v.method === "CRYPTO") {
    if (!v.cryptoAsset.trim()) return "Enter the coin, e.g. USDT";
    if (v.cryptoAddress.trim().length < 20 || /\s/.test(v.cryptoAddress.trim())) return "Paste the full wallet address (no spaces)";
  } else if (!v.paymentDetails.trim()) return "Add the merchant's payment details";
  if (!editing && !v.userId && !v.clientName.trim()) return "Enter the client's name, or pick their account";
  if (v.clientEmail.trim() && !/\S+@\S+\.\S+/.test(v.clientEmail)) return "The client email doesn't look right";
  if (!editing || v.changeDuration) {
    const m = toMinutes(Number(v.duration), v.unit);
    if (!Number.isFinite(m) || m < 5) return "The link must stay open at least 5 minutes";
    if (m > 12 * 7 * 24 * 60) return "The link can stay open 12 weeks at most";
  }
  return null;
}

// What the API expects, from the form.
export function toPayload(v: PaymentLinkFormValues, editing: boolean) {
  const crypto = v.method === "CRYPTO";
  return {
    title: v.title.trim(), description: v.description.trim() || null, amount: v.amount.trim(), currency: v.currency,
    method: v.method,
    cryptoAsset: crypto ? v.cryptoAsset.trim() : null, cryptoNetwork: crypto ? v.cryptoNetwork.trim() || null : null,
    cryptoAddress: crypto ? v.cryptoAddress.trim() : null,
    merchantName: crypto ? null : v.merchantName.trim() || null,
    paymentDetails: v.paymentDetails.trim() || null,
    clientName: v.clientName.trim() || null, clientEmail: v.clientEmail.trim() || null,
    ...(editing ? {} : { userId: v.userId || null, conciergeRequestId: v.conciergeRequestId || null }),
    ...(!editing || v.changeDuration ? { expiresInMinutes: toMinutes(Number(v.duration), v.unit) } : {}),
  };
}

const F = ({ label, hint, htmlFor, children }: { label: string; hint?: string; htmlFor?: string; children: React.ReactNode }) => (
  <div className="space-y-1.5">
    <Label htmlFor={htmlFor} className="text-[12px]">{label}{hint && <span className="text-muted-foreground font-normal"> {hint}</span>}</Label>
    {children}
  </div>
);

export function PaymentLinkForm({ value, onChange, editing = false }: {
  value: PaymentLinkFormValues; onChange: (v: PaymentLinkFormValues) => void; editing?: boolean;
}) {
  const set = <K extends keyof PaymentLinkFormValues>(k: K, val: PaymentLinkFormValues[K]) => onChange({ ...value, [k]: val });
  const [search, setSearch] = useState("");
  const { data: found } = useGetAdminUsers({ search, limit: 5 }, { query: { enabled: !editing && search.trim().length >= 2 } as never });

  return (
    <div className="space-y-6">
      <section className="space-y-4">
        <h3 className="text-[13px] font-semibold text-foreground">What it's for</h3>
        <F label="Title" hint="(the client sees this)" htmlFor="pl-title">
          <Input id="pl-title" value={value.title} onChange={(e) => set("title", e.target.value)} placeholder="e.g. Flight booking: Lagos → London" />
        </F>
        <F label="Description" hint="(optional)" htmlFor="pl-desc">
          <Textarea id="pl-desc" value={value.description} onChange={(e) => set("description", e.target.value)} className="min-h-[70px]" placeholder="What's included, dates, anything the client should know" />
        </F>
        <div className="grid grid-cols-[1fr_130px] gap-3">
          <F label="Amount" htmlFor="pl-amount">
            <Input id="pl-amount" inputMode="decimal" value={value.amount} onChange={(e) => set("amount", e.target.value)} placeholder="0.00" className="font-mono" />
          </F>
          <F label="Currency">
            <Select value={value.currency} onValueChange={(v) => set("currency", v)}>
              <SelectTrigger aria-label="Currency"><SelectValue /></SelectTrigger>
              <SelectContent>{PL_CURRENCIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
            </Select>
          </F>
        </div>
      </section>

      <section className="space-y-4">
        <h3 className="text-[13px] font-semibold text-foreground">How they pay</h3>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Payment method">
          {([["CRYPTO", "Crypto wallet", Wallet], ["MERCHANT", "Merchant pay", Storefront]] as const).map(([m, label, Icon]) => (
            <button key={m} type="button" role="radio" aria-checked={value.method === m} onClick={() => set("method", m)}
              className={cn("flex items-center gap-2.5 rounded-xl border px-3.5 py-3 text-[13.5px] font-medium transition-colors",
                value.method === m ? "border-primary/60 bg-primary/10 text-foreground" : "border-border/60 text-muted-foreground hover:text-foreground")}>
              <Icon size={20} weight="duotone" className={value.method === m ? "text-primary" : ""} />{label}
            </button>
          ))}
        </div>
        {value.method === "CRYPTO" ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <F label="Coin" htmlFor="pl-asset"><Input id="pl-asset" value={value.cryptoAsset} onChange={(e) => set("cryptoAsset", e.target.value.toUpperCase())} placeholder="USDT" /></F>
              <F label="Network" htmlFor="pl-net"><Input id="pl-net" value={value.cryptoNetwork} onChange={(e) => set("cryptoNetwork", e.target.value)} placeholder="TRC20" /></F>
            </div>
            <F label="Wallet address" hint="(we show it with a QR code)" htmlFor="pl-addr">
              <Input id="pl-addr" value={value.cryptoAddress} onChange={(e) => set("cryptoAddress", e.target.value)} className="font-mono text-[12.5px]" spellCheck={false} autoComplete="off" />
            </F>
            <F label="Extra payment information" hint="(optional)" htmlFor="pl-details">
              <Textarea id="pl-details" value={value.paymentDetails} onChange={(e) => set("paymentDetails", e.target.value)} className="min-h-[60px]" placeholder="e.g. Include your reference in the memo" />
            </F>
          </>
        ) : (
          <>
            <F label="Merchant name" hint="(optional)" htmlFor="pl-merchant"><Input id="pl-merchant" value={value.merchantName} onChange={(e) => set("merchantName", e.target.value)} /></F>
            <F label="Payment details" hint="(account, instructions — shown exactly as typed)" htmlFor="pl-details">
              <Textarea id="pl-details" value={value.paymentDetails} onChange={(e) => set("paymentDetails", e.target.value)} className="min-h-[110px] font-mono text-[12.5px]" />
            </F>
          </>
        )}
      </section>

      <section className="space-y-4">
        <h3 className="text-[13px] font-semibold text-foreground">Client</h3>
        {!editing && (
          value.userId ? (
            <div className="flex items-center justify-between rounded-xl border border-border/60 px-3.5 py-2.5 text-[13px]">
              <span><span className="text-muted-foreground">Account:</span> {value.userLabel}</span>
              <button type="button" aria-label="Remove account" onClick={() => onChange({ ...value, userId: "", userLabel: "", conciergeRequestId: "" })}><X size={16} /></button>
            </div>
          ) : (
            <F label="Their VortaHive account" hint="(optional — the request then shows on their dashboard)" htmlFor="pl-search">
              <div className="relative">
                <MagnifyingGlass size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input id="pl-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or email" className="pl-9" />
              </div>
              {search.trim().length >= 2 && (found?.users ?? []).length > 0 && (
                <ul className="rounded-xl border border-border/60 divide-y divide-border/40 overflow-hidden">
                  {found!.users.map((u) => (
                    <li key={u.id}>
                      <button type="button" className="w-full text-left px-3.5 py-2.5 text-[13px] hover:bg-white/[0.04]"
                        onClick={() => { onChange({ ...value, userId: u.id, userLabel: `${u.firstName} ${u.lastName} · ${u.email}` }); setSearch(""); }}>
                        {u.firstName} {u.lastName} <span className="text-muted-foreground">· {u.email}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </F>
          )
        )}
        <div className="grid grid-cols-2 gap-3">
          <F label="Client name" hint={value.userId ? "(optional)" : ""} htmlFor="pl-cname"><Input id="pl-cname" value={value.clientName} onChange={(e) => set("clientName", e.target.value)} placeholder={value.userId ? "From their account" : ""} /></F>
          <F label="Client email" hint="(optional, we email the link)" htmlFor="pl-cemail"><Input id="pl-cemail" type="email" value={value.clientEmail} onChange={(e) => set("clientEmail", e.target.value)} placeholder={value.userId ? "From their account" : ""} /></F>
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-[13px] font-semibold text-foreground">How long it stays open</h3>
        {editing && (
          <label className="flex items-center gap-2 text-[13px]">
            <input type="checkbox" checked={value.changeDuration} onChange={(e) => set("changeDuration", e.target.checked)} />
            Restart the time limit from now
          </label>
        )}
        {(!editing || value.changeDuration) && (
          <div className="grid grid-cols-[1fr_150px] gap-3">
            <Input inputMode="numeric" aria-label="Duration" value={value.duration} onChange={(e) => set("duration", e.target.value.replace(/[^\d.]/g, ""))} />
            <Select value={value.unit} onValueChange={(v) => set("unit", v as DurationUnit)}>
              <SelectTrigger aria-label="Duration unit"><SelectValue /></SelectTrigger>
              <SelectContent>{DURATION_UNITS.map((u) => <SelectItem key={u.value} value={u.value}>{u.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        )}
        <p className="text-[11.5px] text-muted-foreground">Between 5 minutes and 12 weeks. After that the client can't submit a payment.</p>
      </section>
    </div>
  );
}

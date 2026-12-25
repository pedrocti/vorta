import { useState } from "react";
import { Link, useLocation } from "wouter";
import { format } from "date-fns";
import { Loader2, ArrowRight, Store, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  useCreateMerchantDeposit,
  useListMyMerchantDeposits,
  getListMyMerchantDepositsQueryKey,
} from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StatusBadge } from "@/components/shared/StatusBadge";

// Must match the API list in routes/merchantDeposits.ts. NGN is not offered.
export const MERCHANT_CURRENCIES = ["USD", "EUR", "GBP", "CAD", "AUD", "GHS", "KES", "ZAR"];

export function MerchantDepositPanel() {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { data: requests } = useListMyMerchantDeposits();
  const createMut = useCreateMerchantDeposit();
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [note, setNote] = useState("");

  const valid = /^\d{1,10}(\.\d{1,2})?$/.test(amount.trim()) && /[1-9]/.test(amount);

  const submit = () => {
    if (!valid) {
      toast.error("Enter an amount with at most 2 decimals, like 250.00");
      return;
    }
    createMut.mutate(
      { data: { amount: amount.trim(), currency, note: note.trim() || null } },
      {
        onSuccess: (created) => {
          queryClient.invalidateQueries({ queryKey: getListMyMerchantDepositsQueryKey() });
          toast.success("Request sent. We'll reply with the merchant's details.");
          setLocation(`/deposit/merchant/${created.id}`);
        },
        onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Could not send the request"),
      },
    );
  };

  return (
    <div className="space-y-5">
      <Card className="bg-card/50 backdrop-blur-sm border-border/50">
        <CardContent className="p-5 sm:p-6 grid gap-6 md:grid-cols-[1fr_minmax(0,260px)]">
          <div className="space-y-4">
            <div>
              <div className="text-sm font-semibold text-foreground">Request a merchant deposit</div>
              <div className="text-[12px] text-muted-foreground mt-0.5">
                Tell us how much you want to deposit. Our team replies with a verified merchant and exactly how to pay.
              </div>
            </div>
            <div className="grid grid-cols-[1fr_120px] gap-3">
              <div>
                <label className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground mb-1 block">Amount</label>
                <Input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="250.00"
                  inputMode="decimal" className="font-mono" />
              </div>
              <div>
                <label className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground mb-1 block">Currency</label>
                <Select value={currency} onValueChange={setCurrency}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {MERCHANT_CURRENCIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <label className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground mb-1 block">Note (optional)</label>
              <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={500}
                placeholder="Anything our team should know, such as how you prefer to pay" />
            </div>
            <Button onClick={submit} disabled={createMut.isPending || !valid}>
              {createMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Request merchant details"}
            </Button>
          </div>
          <div className="rounded-xl border border-border/50 bg-secondary/20 p-4 h-fit">
            <div className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground font-medium mb-3">How it works</div>
            <ol className="space-y-3">
              {[
                "Send your request with the amount and currency",
                "We reply with a verified merchant, their requirements and how to pay",
                "Pay the merchant, then mark the deposit as paid with your reference",
                "We verify it and credit your balance in USD",
              ].map((step, i) => (
                <li key={step} className="flex gap-2.5 text-[12.5px] leading-snug text-foreground/90">
                  <span className="w-5 h-5 rounded-full bg-primary/10 text-primary text-[10.5px] font-semibold flex items-center justify-center shrink-0">{i + 1}</span>
                  {step}
                </li>
              ))}
            </ol>
            <div className="flex items-start gap-1.5 text-[11px] text-muted-foreground mt-4 pt-3 border-t border-border/50">
              <ShieldCheck className="w-3.5 h-3.5 text-success shrink-0" />
              Only pay the merchant shown in your Vorta account. We will never ask you to pay anyone else.
            </div>
          </div>
        </CardContent>
      </Card>

      {requests && requests.length > 0 && (
        <div className="space-y-2.5">
          <h2 className="text-sm font-semibold tracking-tight text-foreground px-0.5">Your merchant deposits</h2>
          <Card className="overflow-hidden">
            <div className="divide-y divide-border/60">
              {requests.map((r) => (
                <Link key={r.id} href={`/deposit/merchant/${r.id}`}>
                  <div className="px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-secondary/20 cursor-pointer">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-muted/50 flex items-center justify-center shrink-0">
                        <Store className="w-4 h-4" strokeWidth={1.6} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-foreground font-mono">{r.requestedAmount} {r.currency}</div>
                        <div className="text-[11px] text-muted-foreground">{format(new Date(r.createdAt), "MMM d, yyyy · h:mm a")}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <StatusBadge status={r.status} className="text-[10px] h-5 px-1.5" />
                      <ArrowRight className="w-3.5 h-3.5 text-muted-foreground" />
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

import { useState } from "react";
import { useParams } from "wouter";
import { Copy, Check, CheckCircle, Clock, Warning, XCircle, ShieldCheck, CircleNotch } from "@phosphor-icons/react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { useGetPublicPaymentLink, useSubmitPaymentLink, getGetPublicPaymentLinkQueryKey } from "@workspace/api-client-react";
import { VortaLogo } from "@/components/shared/VortaLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useCountdown } from "@/components/payments/PaymentLinkParts";
import { cn } from "@/lib/utils";

const panel = "rounded-[24px] bg-[hsl(220_9%_10%)] ring-1 ring-inset ring-white/[0.07]";

function CopyRow({ label, value, mono = true }: { label: string; value: string; mono?: boolean }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 1800); }
    catch { toast.error("Couldn't copy; press and hold to copy it instead"); }
  };
  return (
    <div className="space-y-1.5">
      <div className="text-[11.5px] uppercase tracking-[0.12em] text-muted-foreground">{label}</div>
      <div className="flex items-start gap-2 rounded-2xl bg-black/30 ring-1 ring-inset ring-white/[0.06] p-3">
        <span className={cn("flex-1 min-w-0 break-all text-[13.5px] text-foreground whitespace-pre-line select-all", mono && "font-mono")}>{value}</span>
        <button type="button" onClick={copy} aria-label={`Copy ${label.toLowerCase()}`} className="shrink-0 p-1.5 rounded-lg hover:bg-white/[0.06] text-primary">
          {done ? <Check size={18} weight="bold" /> : <Copy size={18} />}
        </button>
      </div>
    </div>
  );
}

function Countdown({ expiresAt }: { expiresAt: string }) {
  const t = useCountdown(expiresAt);
  if (!t) return null;
  const cells = [...(t.days ? [[t.days, "days"]] : []), [t.hours, "hrs"], [t.minutes, "min"], [t.seconds, "sec"]] as [number, string][];
  return (
    <div className="flex items-center justify-center gap-2" role="timer" aria-label="Time left to pay">
      {cells.map(([n, l]) => (
        <div key={l} className="min-w-[56px] rounded-xl bg-black/30 ring-1 ring-inset ring-white/[0.06] px-2 py-1.5 text-center">
          <div className="font-mono text-[18px] font-semibold tabular-nums text-foreground">{String(n).padStart(2, "0")}</div>
          <div className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">{l}</div>
        </div>
      ))}
    </div>
  );
}

// The page a client opens from a payment link: /pay/<code>. No login needed.
export default function PayLink() {
  const { code } = useParams<{ code: string }>();
  const qc = useQueryClient();
  const { data: link, isLoading, error } = useGetPublicPaymentLink(code!, { query: { retry: false } as never });
  const submitMut = useSubmitPaymentLink();
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (reference.trim().length < 3) { toast.error("Enter your transaction hash or receipt number"); return; }
    submitMut.mutate({ code: code!, data: { reference: reference.trim(), note: note.trim() || null } }, {
      onSuccess: (updated) => { qc.setQueryData(getGetPublicPaymentLinkQueryKey(code!), updated); window.scrollTo({ top: 0, behavior: "smooth" }); },
      onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Couldn't send your payment details"),
    });
  };

  return (
    <div className="min-h-[100dvh] bg-background px-4 py-8 sm:py-12">
      <div className="mx-auto w-full max-w-[460px] space-y-5">
        <div className="flex justify-center"><VortaLogo size="md" /></div>

        {isLoading ? (
          <div className={cn(panel, "p-10 flex justify-center")}><CircleNotch size={28} className="animate-spin text-primary" /></div>
        ) : error || !link ? (
          <div className={cn(panel, "p-8 text-center space-y-2")}>
            <XCircle size={40} weight="duotone" className="mx-auto text-danger" />
            <h1 className="text-[18px] font-semibold">Payment link not found</h1>
            <p className="text-[13.5px] text-muted-foreground">Check the link you were sent, or contact support@vortahive.com.</p>
          </div>
        ) : (
          <>
            <div className={cn(panel, "p-6 text-center space-y-3")}>
              <div className="text-[12px] uppercase tracking-[0.14em] text-muted-foreground">Payment request · {link.reference}</div>
              <h1 className="text-[19px] font-semibold tracking-[-0.01em] text-foreground">{link.title}</h1>
              <div className="font-mono text-[34px] font-bold tracking-[-0.02em] text-foreground">
                {link.amount} <span className="text-[20px] text-primary">{link.currency}</span>
              </div>
              <div className="text-[13px] text-muted-foreground">For {link.clientName}</div>
              {link.description && <p className="text-[13.5px] text-muted-foreground whitespace-pre-line text-left pt-2 border-t border-white/[0.06]">{link.description}</p>}
            </div>

            {link.status === "CONFIRMED" ? (
              <div className={cn(panel, "p-7 text-center space-y-2")}>
                <CheckCircle size={44} weight="duotone" className="mx-auto text-success" />
                <h2 className="text-[18px] font-semibold">Payment received</h2>
                <p className="text-[13.5px] text-muted-foreground">Thank you. This payment has been confirmed{link.payerReference ? ` (reference ${link.payerReference})` : ""}.</p>
              </div>
            ) : link.status === "SUBMITTED" ? (
              <div className={cn(panel, "p-7 text-center space-y-2")}>
                <Clock size={44} weight="duotone" className="mx-auto text-warning" />
                <h2 className="text-[18px] font-semibold">We're checking your payment</h2>
                <p className="text-[13.5px] text-muted-foreground">We received your reference <span className="font-mono text-foreground">{link.payerReference}</span>. Our team confirms payments by hand; you'll hear from us once it's checked.</p>
              </div>
            ) : link.status === "CANCELLED" || link.status === "EXPIRED" ? (
              <div className={cn(panel, "p-7 text-center space-y-2")}>
                <Warning size={44} weight="duotone" className="mx-auto text-danger" />
                <h2 className="text-[18px] font-semibold">{link.status === "EXPIRED" ? "This payment link has expired" : "This payment link was cancelled"}</h2>
                <p className="text-[13.5px] text-muted-foreground">Please don't send money to these details. Contact support@vortahive.com for a new link.</p>
              </div>
            ) : (
              <>
                <div className={cn(panel, "p-5 space-y-3")}>
                  <div className="text-center text-[12.5px] text-muted-foreground">Time left to pay</div>
                  <Countdown expiresAt={link.expiresAt} />
                </div>

                <div className={cn(panel, "p-5 space-y-4")}>
                  <h2 className="text-[15px] font-semibold">How to pay</h2>
                  {link.crypto ? (
                    <>
                      <p className="text-[13.5px] text-muted-foreground">
                        Send <span className="text-foreground font-medium">{link.amount} {link.currency}</span> as <span className="text-foreground font-medium">{link.crypto.asset}</span>
                        {link.crypto.network ? <> on the <span className="text-foreground font-medium">{link.crypto.network}</span> network</> : null} to this address.
                      </p>
                      {link.crypto.qr && (
                        <div className="flex justify-center">
                          <img src={link.crypto.qr} alt={`QR code for the ${link.crypto.asset} wallet address`} className="w-[200px] h-[200px] rounded-2xl bg-white p-2" />
                        </div>
                      )}
                      <CopyRow label="Wallet address" value={link.crypto.address} />
                      <div className="flex gap-2 rounded-2xl bg-warning/[0.07] ring-1 ring-inset ring-warning/25 p-3 text-[12.5px] text-muted-foreground">
                        <Warning size={18} weight="duotone" className="text-warning shrink-0 mt-0.5" />
                        <span>Only send {link.crypto.asset}{link.crypto.network ? ` on ${link.crypto.network}` : ""}. Coins sent on another network can be lost.</span>
                      </div>
                    </>
                  ) : link.merchant ? (
                    <>
                      {link.merchant.name && <div className="text-[13.5px]"><span className="text-muted-foreground">Merchant:</span> <span className="font-medium">{link.merchant.name}</span></div>}
                      <CopyRow label="Payment details" value={link.merchant.details} />
                    </>
                  ) : null}
                </div>

                <form onSubmit={submit} className={cn(panel, "p-5 space-y-3")} noValidate>
                  <h2 className="text-[15px] font-semibold">I've paid</h2>
                  <p className="text-[12.5px] text-muted-foreground">After paying, enter the transaction hash or receipt number so we can find your payment.</p>
                  <label htmlFor="pay-ref" className="sr-only">Transaction hash or receipt number</label>
                  <Input id="pay-ref" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Transaction hash or receipt number" className="font-mono text-[13px] h-11" autoComplete="off" />
                  <label htmlFor="pay-note" className="sr-only">Note</label>
                  <Textarea id="pay-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" className="min-h-[64px]" />
                  <Button type="submit" className="w-full h-11 rounded-full font-semibold" disabled={submitMut.isPending}>
                    {submitMut.isPending ? <CircleNotch size={18} className="animate-spin" /> : "Submit payment details"}
                  </Button>
                </form>
              </>
            )}

            <p className="flex items-start gap-2 text-[12px] text-muted-foreground px-1">
              <ShieldCheck size={16} weight="duotone" className="text-primary shrink-0 mt-0.5" />
              <span>Only pay using details shown on a vortahive.com page. If anything looks wrong, contact support@vortahive.com before paying.</span>
            </p>
          </>
        )}
      </div>
    </div>
  );
}

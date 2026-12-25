import { useState } from "react";
import { useLocation, useParams } from "wouter";
import { format } from "date-fns";
import { ArrowLeft, Copy, Check, ExternalLink, Loader2, Pencil } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  useAdminGetPaymentLink, useAdminUpdatePaymentLink, useAdminConfirmPaymentLink, useAdminReopenPaymentLink, useAdminCancelPaymentLink,
  getAdminGetPaymentLinkQueryKey, getAdminListPaymentLinksQueryKey,
} from "@workspace/api-client-react";
import type { PaymentLinkAdmin, PaymentLinkUpdateInput } from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PlStatusPill } from "@/components/payments/PaymentLinkParts";
import { PaymentLinkForm, emptyForm, formProblem, toPayload, type PaymentLinkFormValues } from "@/components/payments/PaymentLinkForm";

const ACTION_LABEL: Record<string, string> = {
  PAYMENT_LINK_CREATE: "Created", PAYMENT_LINK_EDIT: "Edited", PAYMENT_LINK_CONFIRM: "Payment confirmed",
  PAYMENT_LINK_REOPEN: "Reopened", PAYMENT_LINK_CANCEL: "Cancelled",
};

function toForm(l: PaymentLinkAdmin): PaymentLinkFormValues {
  return {
    ...emptyForm(), title: l.title, description: l.description ?? "", amount: l.amount, currency: l.currency, method: l.method,
    cryptoAsset: l.cryptoAsset ?? "", cryptoNetwork: l.cryptoNetwork ?? "", cryptoAddress: l.cryptoAddress ?? "",
    merchantName: l.merchantName ?? "", paymentDetails: l.paymentDetails ?? "", clientName: l.clientName, clientEmail: l.clientEmail ?? "",
    changeDuration: false,
  };
}

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="grid grid-cols-[130px_1fr] gap-3 py-2 text-[13px] border-b border-border/40 last:border-0">
    <span className="text-muted-foreground">{label}</span><span className="min-w-0 break-words">{children}</span>
  </div>
);

export default function AdminPaymentLinkDetail() {
  const { id } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const qc = useQueryClient();
  const { data: l, isLoading } = useAdminGetPaymentLink(id!);
  const updateMut = useAdminUpdatePaymentLink();
  const confirmMut = useAdminConfirmPaymentLink();
  const reopenMut = useAdminReopenPaymentLink();
  const cancelMut = useAdminCancelPaymentLink();
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState<PaymentLinkFormValues | null>(null);
  const [editReason, setEditReason] = useState("");
  const [dialog, setDialog] = useState<null | "confirm" | "reopen" | "cancel">(null);
  const [note, setNote] = useState("");

  const refresh = () => {
    qc.invalidateQueries({ queryKey: getAdminGetPaymentLinkQueryKey(id!) });
    qc.invalidateQueries({ queryKey: getAdminListPaymentLinksQueryKey() });
  };
  const fail = (err: unknown) => toast.error(err instanceof Error ? err.message : "Something went wrong");

  if (isLoading || !l) return <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-64 w-full" /></div>;

  const copy = async () => {
    try { await navigator.clipboard.writeText(l.payUrl); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    catch { toast.error("Couldn't copy; select the link and copy it by hand"); }
  };

  const saveEdit = () => {
    if (!editing) return;
    const problem = formProblem(editing, true);
    if (problem) { toast.error(problem); return; }
    if (editReason.trim().length < 3) { toast.error("Say why you're changing it"); return; }
    updateMut.mutate({ id: l.id, data: { ...toPayload(editing, true), reason: editReason.trim() } as PaymentLinkUpdateInput }, {
      onSuccess: () => { toast.success("Payment link updated"); setEditing(null); setEditReason(""); refresh(); },
      onError: fail,
    });
  };

  const runDialog = () => {
    const done = (msg: string) => () => { toast.success(msg); setDialog(null); setNote(""); refresh(); };
    if (dialog === "confirm") confirmMut.mutate({ id: l.id, data: { note: note.trim() || null } }, { onSuccess: done("Marked as paid"), onError: fail });
    if (dialog === "reopen") reopenMut.mutate({ id: l.id, data: { reason: note.trim() } }, { onSuccess: done("Link reopened for payment"), onError: fail });
    if (dialog === "cancel") cancelMut.mutate({ id: l.id, data: { reason: note.trim() } }, { onSuccess: done("Payment link cancelled"), onError: fail });
  };
  const busy = confirmMut.isPending || reopenMut.isPending || cancelMut.isPending;
  const needsReason = dialog === "reopen" || dialog === "cancel";

  return (
    <div className="space-y-6 page-enter max-w-3xl">
      <Button variant="ghost" size="sm" onClick={() => setLocation("/admin/payment-links")}><ArrowLeft className="w-4 h-4 mr-1" /> Payment links</Button>
      <PageHeader title={l.title} description={`${l.reference} · ${l.clientName}`} actions={<PlStatusPill status={l.status} />} />

      <Card className="bg-card/50 border-border/50"><CardContent className="p-5 space-y-3">
        <Label className="text-[12px]">Link to send the client</Label>
        <div className="flex gap-2">
          <Input readOnly value={l.payUrl} className="font-mono text-[12px]" aria-label="Payment link" onFocus={(e) => e.currentTarget.select()} />
          <Button variant="outline" size="icon" onClick={copy} aria-label="Copy link">{copied ? <Check className="w-4 h-4 text-success" /> : <Copy className="w-4 h-4" />}</Button>
          <Button variant="outline" size="icon" asChild aria-label="Open link"><a href={l.payUrl} target="_blank" rel="noreferrer"><ExternalLink className="w-4 h-4" /></a></Button>
        </div>
      </CardContent></Card>

      {l.status === "SUBMITTED" && (
        <Card className="border-warning/40 bg-warning/5"><CardContent className="p-5 space-y-3">
          <div className="text-sm font-semibold">The client says they've paid</div>
          <Row label="Their reference"><span className="font-mono">{l.payerReference}</span></Row>
          {l.payerNote && <Row label="Their note">{l.payerNote}</Row>}
          {l.submittedAt && <Row label="Submitted">{format(new Date(l.submittedAt), "MMM d, yyyy · HH:mm")}</Row>}
          <p className="text-[12px] text-muted-foreground">Check the money has actually arrived (wallet or merchant) before confirming.</p>
          <div className="flex gap-2 flex-wrap">
            <Button onClick={() => setDialog("confirm")}>Confirm payment received</Button>
            <Button variant="outline" onClick={() => setDialog("reopen")}>Reference didn't check out</Button>
          </div>
        </CardContent></Card>
      )}

      {editing ? (
        <Card className="bg-card/50 border-border/50"><CardContent className="p-5 sm:p-6 space-y-5">
          <PaymentLinkForm value={editing} onChange={setEditing} editing />
          <div className="space-y-1.5">
            <Label htmlFor="pl-reason" className="text-[12px]">Reason for the change <span className="text-muted-foreground font-normal">(kept in the history)</span></Label>
            <Input id="pl-reason" value={editReason} onChange={(e) => setEditReason(e.target.value)} placeholder="e.g. Corrected the amount" />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => { setEditing(null); setEditReason(""); }}>Discard</Button>
            <Button onClick={saveEdit} disabled={updateMut.isPending}>{updateMut.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}Save changes</Button>
          </div>
        </CardContent></Card>
      ) : (
        <Card className="bg-card/50 border-border/50"><CardContent className="p-5">
          <div className="flex items-center justify-between mb-2">
            <div className="text-sm font-semibold">Details</div>
            {(l.status === "ACTIVE" || l.status === "EXPIRED") && (
              <Button variant="ghost" size="sm" onClick={() => setEditing(toForm(l))}><Pencil className="w-3.5 h-3.5 mr-1.5" />Edit</Button>
            )}
          </div>
          <Row label="Amount"><span className="font-mono font-semibold">{l.amount} {l.currency}</span></Row>
          {l.description && <Row label="Description"><span className="whitespace-pre-line">{l.description}</span></Row>}
          {l.method === "CRYPTO" ? (
            <>
              <Row label="Pay with">{l.cryptoAsset}{l.cryptoNetwork ? ` on ${l.cryptoNetwork}` : ""}</Row>
              <Row label="Wallet address"><span className="font-mono text-[12px]">{l.cryptoAddress}</span></Row>
            </>
          ) : (
            <Row label="Merchant">{l.merchantName || "—"}</Row>
          )}
          {l.paymentDetails && <Row label="Payment details"><span className="whitespace-pre-line font-mono text-[12px]">{l.paymentDetails}</span></Row>}
          <Row label="Client">{l.clientName}{l.clientEmail ? ` · ${l.clientEmail}` : ""}{l.userId ? " · has an account" : ""}</Row>
          {l.conciergeRequestId && <Row label="Concierge"><a className="text-primary hover:underline" href={`/admin/concierge/${l.conciergeRequestId}`}>Open request</a></Row>}
          <Row label={l.status === "EXPIRED" ? "Expired" : "Open until"}>{format(new Date(l.expiresAt), "MMM d, yyyy · HH:mm")}</Row>
          {l.confirmedAt && <Row label="Confirmed">{format(new Date(l.confirmedAt), "MMM d, yyyy · HH:mm")}{l.payerReference ? ` · ref ${l.payerReference}` : ""}</Row>}
          {l.cancelReason && <Row label="Cancelled">{l.cancelReason}</Row>}
          {l.status === "EXPIRED" && <p className="text-[12px] text-muted-foreground mt-3">Expired. Edit it and restart the time limit to reopen it.</p>}
          {(l.status === "ACTIVE" || l.status === "EXPIRED" || l.status === "SUBMITTED") && (
            <div className="flex gap-2 flex-wrap mt-4">
              {l.status !== "SUBMITTED" && <Button variant="outline" onClick={() => setDialog("confirm")}>Mark as paid</Button>}
              <Button variant="outline" className="text-danger" onClick={() => setDialog("cancel")}>Cancel link</Button>
            </div>
          )}
        </CardContent></Card>
      )}

      <Card className="bg-card/50 border-border/50"><CardContent className="p-5">
        <div className="text-sm font-semibold mb-2">History</div>
        <ul className="space-y-2">
          {l.history.map((h, i) => {
            const after = (h.after ?? {}) as Record<string, unknown>;
            const why = (after["reason"] ?? after["note"]) as string | undefined;
            return (
              <li key={i} className="text-[12.5px] flex gap-3">
                <span className="text-muted-foreground shrink-0 w-[130px]">{format(new Date(h.at), "MMM d · HH:mm")}</span>
                <span>{ACTION_LABEL[h.action] ?? h.action}{why ? <span className="text-muted-foreground"> — {why}</span> : null}</span>
              </li>
            );
          })}
        </ul>
      </CardContent></Card>

      <Dialog open={!!dialog} onOpenChange={(o) => { if (!o) { setDialog(null); setNote(""); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialog === "confirm" ? "Confirm payment received" : dialog === "reopen" ? "Reopen for payment" : "Cancel payment link"}</DialogTitle>
            <DialogDescription>
              {dialog === "confirm" ? "Only confirm once you've seen the money arrive. This records the payment; it doesn't change any balance."
                : dialog === "reopen" ? "Clears the client's reference so they can submit again."
                : "The client will no longer be able to pay with this link."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="pl-note" className="text-[12px]">{needsReason ? "Reason" : "Note (optional)"}</Label>
            <Textarea id="pl-note" value={note} onChange={(e) => setNote(e.target.value)} className="min-h-[70px]"
              placeholder={dialog === "confirm" ? "e.g. Seen on Tronscan, 850.5 USDT" : ""} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(null)}>Back</Button>
            <Button onClick={runDialog} disabled={busy || (needsReason && note.trim().length < 3)} variant={dialog === "cancel" ? "destructive" : "default"}>
              {busy && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              {dialog === "confirm" ? "Confirm" : dialog === "reopen" ? "Reopen" : "Cancel link"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

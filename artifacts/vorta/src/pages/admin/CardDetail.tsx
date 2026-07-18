import { useState } from "react";
import { useLocation, useParams } from "wouter";
import { format } from "date-fns";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft, CreditCard, Check, X, Truck, Zap, Ban, Loader2,
} from "lucide-react";
import {
  useAdminGetCard,
  useAdminApproveCard,
  useAdminDeclineCard,
  useAdminMarkCardShipped,
  useAdminActivateCard,
  useAdminCloseCard,
  getAdminGetCardQueryKey,
  getAdminListCardsQueryKey,
} from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

export default function AdminCardDetail() {
  const params = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const qc = useQueryClient();
  const { data: card, isLoading } = useAdminGetCard(params.id);

  const approveMut = useAdminApproveCard();
  const declineMut = useAdminDeclineCard();
  const shipMut = useAdminMarkCardShipped();
  const activateMut = useAdminActivateCard();
  const closeMut = useAdminCloseCard();

  const [approveOpen, setApproveOpen] = useState(false);
  const [declineOpen, setDeclineOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);

  const [cardBrand, setCardBrand] = useState<"VISA" | "MASTERCARD">("VISA");
  const [cardLast4, setCardLast4] = useState("");
  const [cardExpiry, setCardExpiry] = useState("");
  const [partnerCardId, setPartnerCardId] = useState("");
  const [approveNotes, setApproveNotes] = useState("");

  const [declineReason, setDeclineReason] = useState("");
  const [closeReason, setCloseReason] = useState("");

  const refresh = () => {
    qc.invalidateQueries({ queryKey: getAdminGetCardQueryKey(params.id) });
    qc.invalidateQueries({ queryKey: getAdminListCardsQueryKey() });
  };

  const handleApprove = () => {
    if (!cardLast4 || !/^\d{4}$/.test(cardLast4)) { toast.error("Last 4 digits must be exactly 4 numbers"); return; }
    if (!cardExpiry || !/^(0[1-9]|1[0-2])\/\d{2}$/.test(cardExpiry)) { toast.error("Expiry must be MM/YY"); return; }
    if (!partnerCardId.trim()) { toast.error("Partner card ID is required"); return; }

    approveMut.mutate({
      id: params.id,
      data: { cardBrand, cardLast4, cardExpiry, partnerCardId: partnerCardId.trim(), reviewerNotes: approveNotes.trim() || undefined },
    }, {
      onSuccess: () => { toast.success("Card approved"); setApproveOpen(false); refresh(); },
      onError: (err: any) => toast.error(err.message || "Failed to approve"),
    });
  };

  const handleDecline = () => {
    if (!declineReason.trim()) { toast.error("Decline reason is required"); return; }
    declineMut.mutate({ id: params.id, data: { reason: declineReason.trim() } }, {
      onSuccess: () => { toast.success("Card declined"); setDeclineOpen(false); refresh(); },
      onError: (err: any) => toast.error(err.message || "Failed to decline"),
    });
  };

  const handleShip = () => {
    shipMut.mutate({ id: params.id }, {
      onSuccess: () => { toast.success("Marked as shipped"); refresh(); },
      onError: (err: any) => toast.error(err.message || "Failed to update"),
    });
  };

  const handleActivate = () => {
    activateMut.mutate({ id: params.id }, {
      onSuccess: () => { toast.success("Card activated"); refresh(); },
      onError: (err: any) => toast.error(err.message || "Failed to activate"),
    });
  };

  const handleClose = () => {
    if (!closeReason.trim()) { toast.error("Closure reason is required"); return; }
    closeMut.mutate({ id: params.id, data: { reason: closeReason.trim() } }, {
      onSuccess: () => { toast.success("Card closed"); setCloseOpen(false); refresh(); },
      onError: (err: any) => toast.error(err.message || "Failed to close"),
    });
  };

  if (isLoading) {
    return (
      <div className="space-y-6 max-w-2xl">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-40 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
      </div>
    );
  }

  if (!card) {
    return (
      <div className="max-w-md mx-auto text-center py-16">
        <h2 className="text-[18px] font-semibold text-foreground mb-2">Application not found</h2>
        <Button onClick={() => setLocation("/admin/cards")}>Back to Card Applications</Button>
      </div>
    );
  }

  const anyCard = card as any;
  const canApproveOrDecline = anyCard.status === "PENDING";
  const canShip = anyCard.status === "APPROVED";
  const canActivate = anyCard.status === "APPROVED" || anyCard.status === "SHIPPED";
  const canClose = !["CLOSED", "DECLINED", "EXPIRED"].includes(anyCard.status);

  return (
    <div className="space-y-6 max-w-2xl">
      <button
        onClick={() => setLocation("/admin/cards")}
        className="inline-flex items-center gap-1.5 text-[12.5px] text-muted-foreground hover:text-foreground transition-colors -ml-2 px-2 py-1 rounded-md hover:bg-muted/40"
      >
        <ArrowLeft className="w-3.5 h-3.5" strokeWidth={2} /> Back to Card Applications
      </button>

      <div>
        <PageHeader title={anyCard.cardholderName} description={anyCard.userEmail} />
        <div className="mt-3">
          <StatusBadge status={anyCard.status} className="text-[10.5px] h-6 px-2" />
        </div>
      </div>

      <Card>
        <CardContent className="p-5 sm:p-6 space-y-4">
          <div className="text-[10.5px] uppercase tracking-[0.15em] text-muted-foreground font-medium">Application details</div>
          <DetailRow label="Cardholder name" value={anyCard.cardholderName} />
          <DetailRow label="Shipping address" value={formatAddress(anyCard.shippingAddress)} />
          <DetailRow label="PIN preference" value={anyCard.pinPreference} />
          <DetailRow label="KYC status" value={anyCard.userKycStatus} />
          <DetailRow label="Submitted" value={format(new Date(anyCard.createdAt), "MMM d, yyyy · h:mm a")} />
          {anyCard.cardBrand && (
            <>
              <div className="pt-3 border-t border-border/40" />
              <DetailRow label="Card brand" value={anyCard.cardBrand} />
              <DetailRow label="Last 4" value={anyCard.cardLast4} />
              <DetailRow label="Expiry" value={anyCard.cardExpiry} />
            </>
          )}
          {anyCard.declineReason && <DetailRow label="Decline reason" value={anyCard.declineReason} warn />}
          {anyCard.closureReason && <DetailRow label="Closure reason" value={anyCard.closureReason} warn />}
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-2">
        {canApproveOrDecline && (
          <>
            <Button onClick={() => setApproveOpen(true)}><Check className="w-4 h-4 mr-1.5" /> Approve</Button>
            <Button variant="outline" onClick={() => setDeclineOpen(true)} className="text-danger border-danger/40 hover:bg-danger/5">
              <X className="w-4 h-4 mr-1.5" /> Decline
            </Button>
          </>
        )}
        {canShip && (
          <Button onClick={handleShip} disabled={shipMut.isPending}>
            {shipMut.isPending ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Truck className="w-4 h-4 mr-1.5" />} Mark Shipped
          </Button>
        )}
        {canActivate && (
          <Button onClick={handleActivate} disabled={activateMut.isPending}>
            {activateMut.isPending ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Zap className="w-4 h-4 mr-1.5" />} Activate
          </Button>
        )}
        {canClose && (
          <Button variant="outline" onClick={() => setCloseOpen(true)} className="text-danger border-danger/40 hover:bg-danger/5">
            <Ban className="w-4 h-4 mr-1.5" /> Close
          </Button>
        )}
      </div>

      {/* Approve dialog */}
      <Dialog open={approveOpen} onOpenChange={setApproveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Approve Card</DialogTitle>
            <DialogDescription>Enter the real card details from your BIN partner.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="grid grid-cols-2 gap-3">
              <Select value={cardBrand} onValueChange={(v) => setCardBrand(v as "VISA" | "MASTERCARD")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="VISA">VISA</SelectItem>
                  <SelectItem value="MASTERCARD">MASTERCARD</SelectItem>
                </SelectContent>
              </Select>
              <Input placeholder="Last 4 (e.g. 8842)" value={cardLast4} onChange={(e) => setCardLast4(e.target.value)} maxLength={4} />
            </div>
            <Input placeholder="Expiry MM/YY" value={cardExpiry} onChange={(e) => setCardExpiry(e.target.value)} />
            <Input placeholder="Partner card ID" value={partnerCardId} onChange={(e) => setPartnerCardId(e.target.value)} />
            <Textarea placeholder="Reviewer notes (optional)" value={approveNotes} onChange={(e) => setApproveNotes(e.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setApproveOpen(false)}>Cancel</Button>
            <Button onClick={handleApprove} disabled={approveMut.isPending}>
              {approveMut.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} Approve
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Decline dialog */}
      <Dialog open={declineOpen} onOpenChange={setDeclineOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Decline Card</DialogTitle></DialogHeader>
          <Textarea placeholder="Reason (shown to user)" value={declineReason} onChange={(e) => setDeclineReason(e.target.value)} className="my-2" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeclineOpen(false)}>Cancel</Button>
            <Button variant="destructive" onClick={handleDecline} disabled={declineMut.isPending}>
              {declineMut.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} Decline
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Close dialog */}
      <Dialog open={closeOpen} onOpenChange={setCloseOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Close Card</DialogTitle></DialogHeader>
          <Textarea placeholder="Closure reason" value={closeReason} onChange={(e) => setCloseReason(e.target.value)} className="my-2" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setCloseOpen(false)}>Cancel</Button>
            <Button variant="destructive" onClick={handleClose} disabled={closeMut.isPending}>
              {closeMut.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function formatAddress(addr: any): string {
  if (!addr || typeof addr !== "object") return "—";
  const parts = [addr.line1, addr.line2, addr.city, addr.region, addr.postcode, addr.country]
    .filter((p) => p && String(p).trim().length > 0);
  return parts.join(", ") || "—";
}

function DetailRow({ label, value, warn = false }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-3 text-[12.5px]">
      <span className="text-muted-foreground">{label}</span>
      <span className={warn ? "text-danger font-medium text-right" : "text-foreground font-medium text-right"}>{value}</span>
    </div>
  );
}

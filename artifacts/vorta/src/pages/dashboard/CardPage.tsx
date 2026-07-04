import { useState } from "react";
import { useLocation } from "wouter";
import { format } from "date-fns";
import {
  CreditCard, Sparkles, Loader2, Check, X, AlertTriangle, ShieldCheck,
  ArrowRight, Clock, MapPin, ChevronDown, RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetMe,
  useListMyCards,
  useCreateCard,
  useReportCardLost,
  getListMyCardsQueryKey,
} from "@workspace/api-client-react";
import type { CardApplication } from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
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
import { VortaCard, VortaCardStyles } from "@/components/card/VortaCard";
import { cn } from "@/lib/utils";

const STATUS_META: Record<string, { label: string; color: string; description: string }> = {
  PENDING:   { label: "Application received",  color: "bg-primary/10 text-primary border-primary/30",   description: "Our team is reviewing. You will hear from us within 3 business days." },
  APPROVED:  { label: "Approved",              color: "bg-success/10 text-success border-success/30",   description: "Your card is being prepared for shipping." },
  SHIPPED:   { label: "On the way",            color: "bg-primary/10 text-primary border-primary/30",   description: "Your card is in transit. Activate on arrival." },
  ACTIVE:    { label: "Active",                color: "bg-success/10 text-success border-success/30",   description: "Ready to spend anywhere Visa is accepted." },
  SUSPENDED: { label: "Suspended",             color: "bg-warning/10 text-warning border-warning/30",   description: "Card is frozen. Contact support to resolve." },
  DECLINED:  { label: "Declined",              color: "bg-danger/10 text-danger border-danger/30",      description: "This application was not approved." },
  CLOSED:    { label: "Closed",                color: "bg-secondary/40 text-muted-foreground border-border/50", description: "Card is permanently closed." },
  EXPIRED:   { label: "Expired",               color: "bg-secondary/40 text-muted-foreground border-border/50", description: "Card reached its expiry date." },
};

const ACTIVE_STATUSES = ["PENDING", "APPROVED", "SHIPPED", "ACTIVE", "SUSPENDED"];
const PAST_STATUSES = ["CLOSED", "DECLINED", "EXPIRED"];

export default function CardPage() {
  const { data: user } = useGetMe();
  const { data: cards, isLoading } = useListMyCards({
    query: { queryKey: getListMyCardsQueryKey(), refetchInterval: 30000 },
  });

  const activeCard = cards?.find((c) => ACTIVE_STATUSES.includes(c.status));
  const pastCards = cards?.filter((c) => PAST_STATUSES.includes(c.status)) ?? [];

  const isKycVerified = user?.kycStatus === "APPROVED";

  return (
    <div className="space-y-8 page-enter">
      <VortaCardStyles />

      <PageHeader
        title="Vorta Card"
        description="A single card for every account. Powered by our issuing partner."
      />

      {!isKycVerified && (
        <div className="rounded-xl border border-warning/40 bg-warning/5 p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-warning shrink-0 mt-0.5" />
          <div className="text-sm">
            <div className="font-medium mb-1">KYC required</div>
            <div className="text-muted-foreground text-xs leading-relaxed">
              You need to complete identity verification before applying for a card.
            </div>
          </div>
        </div>
      )}

      {isLoading ? (
        <Skeleton className="h-64 rounded-2xl" />
      ) : activeCard ? (
        <ActiveCardSection card={activeCard} kycVerified={isKycVerified} />
      ) : (
        <NoCardSection userName={user ? `${user.firstName} ${user.lastName}`.trim() : ""} kycVerified={isKycVerified} />
      )}

      {pastCards.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold tracking-tight text-foreground">Past cards</h2>
            <span className="text-xs text-muted-foreground">{pastCards.length} closed</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {pastCards.map((c) => <PastCardTile key={c.id} card={c} />)}
          </div>
        </div>
      )}
    </div>
  );
}

// ==========================================================================
// NO CARD — apply hero
// ==========================================================================
function NoCardSection({ userName, kycVerified }: { userName: string; kycVerified: boolean }) {
  const [showApply, setShowApply] = useState(false);
  return (
    <>
      <Card className="bg-card/50 backdrop-blur-sm border-border/50 overflow-hidden">
        <CardContent className="p-6 sm:p-10">
          <div className="grid grid-cols-1 lg:grid-cols-[1fr,auto] gap-8 items-center">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.2em] text-primary bg-primary/10 border border-primary/30 rounded-full px-2 py-0.5 font-medium">
                <Sparkles className="w-3 h-3" /> Introducing
              </div>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight leading-tight">
                One card.<br />Every account.
              </h2>
              <p className="text-sm text-muted-foreground leading-relaxed max-w-md">
                Your Vorta card spends any balance in your account. Fund it with crypto, hold in fiat, use it anywhere.
              </p>
              <div className="flex flex-wrap gap-2 pt-2">
                <FeaturePill icon={ShieldCheck} label="Global acceptance" />
                <FeaturePill icon={Sparkles} label="Cashback on every purchase" />
                <FeaturePill icon={CreditCard} label="Digital & physical" />
              </div>
              <Button
                size="lg"
                onClick={() => setShowApply(true)}
                disabled={!kycVerified}
                className="mt-4"
              >
                Apply for card
                <ArrowRight className="w-4 h-4 ml-1.5" />
              </Button>
              {!kycVerified && (
                <div className="text-[11px] text-muted-foreground italic">
                  Complete KYC first to apply
                </div>
              )}
            </div>
            <div className="flex justify-center">
              <VortaCard
                data={{
                  cardholderName: userName || "YOUR NAME",
                  last4: "0000",
                  expiry: "00/00",
                  brand: "VISA",
                }}
                idle={true}
                interactive={true}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <ApplyDialog open={showApply} onOpenChange={setShowApply} defaultName={userName} />
    </>
  );
}

function FeaturePill({ icon: Icon, label }: { icon: React.ComponentType<{ className?: string }>; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground bg-secondary/40 border border-border/40 rounded-full px-2.5 py-1">
      <Icon className="w-3 h-3 text-primary" />
      {label}
    </span>
  );
}

// ==========================================================================
// ACTIVE CARD — real data
// ==========================================================================
function ActiveCardSection({ card, kycVerified }: { card: CardApplication; kycVerified: boolean }) {
  const [showReport, setShowReport] = useState(false);
  const queryClient = useQueryClient();
  const reportMut = useReportCardLost();

  const statusMeta = STATUS_META[card.status];
  const canReport = ["ACTIVE", "SHIPPED"].includes(card.status);
  const isPending = card.status === "PENDING";

  // Card data — for PENDING/APPROVED without display data yet, show muted preview
  const cardData = {
    cardholderName: card.cardholderName,
    last4: card.cardLast4 ?? "••••",
    expiry: card.cardExpiry ?? "••/••",
    brand: (card.cardBrand as "VISA" | "MASTERCARD") ?? "VISA",
  };

  const handleReport = () => {
    reportMut.mutate({ id: card.id }, {
      onSuccess: () => {
        toast.success("Card suspended. Contact support to arrange replacement.");
        queryClient.invalidateQueries({ queryKey: getListMyCardsQueryKey() });
        setShowReport(false);
      },
      onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Failed"),
    });
  };

  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-[auto,1fr] gap-8 items-start">
        <div className="mx-auto lg:mx-0 relative">
          <VortaCard
            data={cardData}
            idle={!isPending}
            interactive={!isPending}
            muted={isPending || card.status === "SUSPENDED"}
          />
          {isPending && (
            <div className="absolute inset-x-0 -bottom-2 flex justify-center pointer-events-none">
              <span className="text-[10px] uppercase tracking-[0.2em] px-2.5 py-1 rounded-full border font-medium bg-primary/10 text-primary border-primary/30 animate-pulse">
                Reviewing
              </span>
            </div>
          )}
        </div>

        <div className="space-y-5 pt-2">
          <div className="space-y-2">
            <span className={cn(
              "inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.15em] px-2 py-0.5 rounded-full border font-medium",
              statusMeta?.color,
            )}>
              {statusMeta?.label ?? card.status}
            </span>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {statusMeta?.description}
            </p>
          </div>

          {card.status === "SUSPENDED" && card.suspensionReason && (
            <div className="rounded-xl border border-warning/40 bg-warning/5 p-3 text-xs">
              <div className="text-warning font-medium mb-0.5">Why is this suspended?</div>
              <div className="text-muted-foreground">{card.suspensionReason}</div>
            </div>
          )}

          {/* Card facts */}
          <div className="rounded-xl border border-border/50 bg-card/40 p-4 space-y-2 text-xs">
            <FactRow label="Applied" value={format(new Date(card.createdAt), "MMM d, yyyy")} />
            {card.reviewedAt && <FactRow label="Reviewed" value={format(new Date(card.reviewedAt), "MMM d, yyyy")} />}
            {card.shippedAt && <FactRow label="Shipped" value={format(new Date(card.shippedAt), "MMM d, yyyy")} />}
            {card.activatedAt && <FactRow label="Activated" value={format(new Date(card.activatedAt), "MMM d, yyyy")} />}
            {card.cardLast4 && <FactRow label="Card" value={`•••• ${card.cardLast4}`} mono />}
          </div>

          {canReport && (
            <div className="flex flex-wrap gap-2 pt-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setShowReport(true)}
                className="border-danger/40 text-danger hover:bg-danger/10 hover:text-danger"
              >
                <AlertTriangle className="w-3.5 h-3.5 mr-1.5" />
                Report lost or stolen
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Report lost dialog */}
      <Dialog open={showReport} onOpenChange={setShowReport}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Report card lost or stolen</DialogTitle>
            <DialogDescription>
              Your card will be immediately suspended. This cannot be undone — a replacement will need to be issued.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowReport(false)}>Cancel</Button>
            <Button
              onClick={handleReport}
              disabled={reportMut.isPending}
              className="bg-danger hover:bg-danger/90 text-danger-foreground"
            >
              {reportMut.isPending && <Loader2 className="w-4 h-4 animate-spin mr-1.5" />}
              Suspend now
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function FactRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className={cn("text-foreground", mono && "font-mono")}>{value}</span>
    </div>
  );
}

// ==========================================================================
// PAST CARDS — muted static preview
// ==========================================================================
function PastCardTile({ card }: { card: CardApplication }) {
  const statusMeta = STATUS_META[card.status];
  return (
    <div className="rounded-xl bg-card/30 border border-border/40 p-4 space-y-3">
      <VortaCard
        data={{
          cardholderName: card.cardholderName,
          last4: card.cardLast4 ?? "••••",
          expiry: card.cardExpiry ?? "••/••",
          brand: (card.cardBrand as "VISA" | "MASTERCARD") ?? "VISA",
        }}
        interactive={false}
        idle={false}
        muted={true}
        compact={true}
      />
      <div className="space-y-1">
        <span className={cn(
          "inline-flex text-[9px] uppercase tracking-[0.15em] px-1.5 py-0.5 rounded border font-medium",
          statusMeta?.color,
        )}>
          {statusMeta?.label ?? card.status}
        </span>
        {card.declineReason && (
          <div className="text-[11px] text-muted-foreground italic mt-1">"{card.declineReason}"</div>
        )}
        {card.closureReason && (
          <div className="text-[11px] text-muted-foreground italic mt-1">"{card.closureReason}"</div>
        )}
        <div className="text-[10px] text-muted-foreground pt-1">
          {card.closedAt ? `Closed ${format(new Date(card.closedAt), "MMM yyyy")}` :
           card.reviewedAt ? `${format(new Date(card.reviewedAt), "MMM yyyy")}` :
           format(new Date(card.createdAt), "MMM yyyy")}
        </div>
      </div>
    </div>
  );
}

// ==========================================================================
// APPLY DIALOG
// ==========================================================================
function ApplyDialog({ open, onOpenChange, defaultName }: {
  open: boolean; onOpenChange: (v: boolean) => void; defaultName: string;
}) {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const createMut = useCreateCard();

  const [cardholderName, setCardholderName] = useState(defaultName.toUpperCase().slice(0, 26));
  const [line1, setLine1] = useState("");
  const [line2, setLine2] = useState("");
  const [city, setCity] = useState("");
  const [region, setRegion] = useState("");
  const [postcode, setPostcode] = useState("");
  const [country, setCountry] = useState("United Kingdom");
  const [pinPref, setPinPref] = useState("custom-set-later");

  const canSubmit = cardholderName.trim().length >= 2 && line1.trim() && city.trim() && country.trim();

  const handleSubmit = () => {
    createMut.mutate({
      data: {
        cardholderName: cardholderName.trim(),
        shippingAddress: {
          line1: line1.trim(),
          line2: line2.trim() || undefined,
          city: city.trim(),
          region: region.trim() || undefined,
          postcode: postcode.trim() || undefined,
          country: country.trim(),
        } as unknown as Record<string, unknown>,
        pinPreference: pinPref,
      },
    }, {
      onSuccess: () => {
        toast.success("Application received. We will review within 3 business days.");
        queryClient.invalidateQueries({ queryKey: getListMyCardsQueryKey() });
        onOpenChange(false);
      },
      onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Failed to submit"),
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Apply for your Vorta card</DialogTitle>
          <DialogDescription>
            Your card will be shipped to the address below. Enter your name exactly as you want it on the card.
          </DialogDescription>
        </DialogHeader>

        <div className="py-2 space-y-4 max-h-[60vh] overflow-y-auto pr-2">
          <div>
            <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">
              Cardholder name <span className="text-danger">*</span>
            </label>
            <Input
              value={cardholderName}
              onChange={(e) => setCardholderName(e.target.value.toUpperCase().slice(0, 26))}
              placeholder="AS EMBOSSED ON CARD"
              maxLength={26}
              className="font-mono uppercase tracking-wider"
            />
            <div className="text-[10px] text-muted-foreground mt-1 text-right tabular-nums">
              {cardholderName.length}/26
            </div>
          </div>

          <div className="pt-2 border-t border-border/40">
            <div className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-3 flex items-center gap-1.5">
              <MapPin className="w-3 h-3" />
              Shipping address
            </div>
            <div className="space-y-2.5">
              <Field label="Line 1" required>
                <Input value={line1} onChange={(e) => setLine1(e.target.value)} placeholder="Street number and name" />
              </Field>
              <Field label="Line 2 (optional)">
                <Input value={line2} onChange={(e) => setLine2(e.target.value)} placeholder="Apt, suite, unit" />
              </Field>
              <div className="grid grid-cols-2 gap-2.5">
                <Field label="City" required>
                  <Input value={city} onChange={(e) => setCity(e.target.value)} />
                </Field>
                <Field label="Region / state">
                  <Input value={region} onChange={(e) => setRegion(e.target.value)} />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <Field label="Postcode">
                  <Input value={postcode} onChange={(e) => setPostcode(e.target.value)} />
                </Field>
                <Field label="Country" required>
                  <Input value={country} onChange={(e) => setCountry(e.target.value)} />
                </Field>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-border/40">
            <Field label="PIN preference">
              <Select value={pinPref} onValueChange={setPinPref}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="custom-set-later">Set my own PIN after activation</SelectItem>
                  <SelectItem value="auto">Auto-generated (mailed separately)</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleSubmit} disabled={!canSubmit || createMut.isPending}>
            {createMut.isPending && <Loader2 className="w-4 h-4 animate-spin mr-1.5" />}
            Submit application
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div>
      <label className="text-[11px] uppercase tracking-[0.1em] text-muted-foreground mb-1 block">
        {label}{required && <span className="text-danger ml-0.5">*</span>}
      </label>
      {children}
    </div>
  );
}

import { CreditCard, Landmark, Sparkles, Lock, Check } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

// A preview of a deposit method that is not live yet. It shows what the method
// will look like, but has no inputs: nothing can be typed, sent or stored.
type Kind = "card" | "bank";

const COPY: Record<Kind, {
  title: string;
  blurb: string;
  icon: React.ElementType;
  fields: { label: string; sample: string; half?: boolean }[];
  steps: string[];
}> = {
  card: {
    title: "Card deposits",
    blurb: "Top up your balance with a debit or credit card, credited in USD.",
    icon: CreditCard,
    fields: [
      { label: "Amount", sample: "$250.00" },
      { label: "Card number", sample: "•••• •••• •••• ••••" },
      { label: "Expiry", sample: "MM / YY", half: true },
      { label: "Security code", sample: "•••", half: true },
      { label: "Name on card", sample: "As printed on the card" },
    ],
    steps: [
      "Enter the amount and pay securely through our licensed card partner",
      "Your card is charged in your own currency",
      "Your Vorta balance is credited in USD within minutes",
    ],
  },
  bank: {
    title: "Bank transfer deposits",
    blurb: "Send money from your bank account and we credit your balance in USD.",
    icon: Landmark,
    fields: [
      { label: "Amount", sample: "$1,000.00" },
      { label: "Your bank", sample: "Bank name" },
      { label: "Account name", sample: "Name on your account" },
      { label: "Transfer reference", sample: "Shown here once live", half: true },
      { label: "Currency", sample: "USD, EUR, GBP", half: true },
    ],
    steps: [
      "Get Vorta's account details and your personal reference",
      "Send the transfer from your bank's app",
      "We match your reference and credit your balance in USD",
    ],
  },
};

export function ComingSoonMethod({ kind }: { kind: Kind }) {
  const c = COPY[kind];
  return (
    <Card className="bg-card/50 backdrop-blur-sm border-border/50 overflow-hidden">
      <div className="flex items-start gap-3 px-5 py-3.5 bg-primary/[0.06] border-b border-primary/20">
        <Sparkles className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        <div className="text-[12.5px] leading-relaxed">
          <span className="font-medium text-foreground">Coming soon.</span>{" "}
          <span className="text-muted-foreground">
            {c.title} aren't available yet. We'll let you know the moment they're live in your region.
            Until then you can deposit with crypto or through a merchant.
          </span>
        </div>
      </div>
      <CardContent className="p-5 sm:p-6 grid gap-6 md:grid-cols-[1fr_minmax(0,260px)]">
        <div className="space-y-4" aria-hidden="true">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-muted/50 flex items-center justify-center">
              <c.icon className="w-4 h-4" strokeWidth={1.6} />
            </div>
            <div>
              <div className="text-sm font-semibold text-foreground">{c.title}</div>
              <div className="text-[11.5px] text-muted-foreground">{c.blurb}</div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 opacity-60 select-none">
            {c.fields.map((f) => (
              <div key={f.label} className={f.half ? "col-span-1" : "col-span-2"}>
                <div className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground mb-1">{f.label}</div>
                <div className="h-10 rounded-md border border-dashed border-border bg-background/40 px-3 flex items-center text-[13px] text-muted-foreground font-mono">
                  {f.sample}
                </div>
              </div>
            ))}
          </div>
          <Button disabled className="w-full sm:w-auto">
            <Lock className="w-3.5 h-3.5 mr-1.5" /> Not available yet
          </Button>
        </div>
        <div className="rounded-xl border border-border/50 bg-secondary/20 p-4 h-fit">
          <div className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground font-medium mb-3">How it will work</div>
          <ol className="space-y-3">
            {c.steps.map((step, i) => (
              <li key={step} className="flex gap-2.5 text-[12.5px] leading-snug text-foreground/90">
                <span className="w-5 h-5 rounded-full bg-primary/10 text-primary text-[10.5px] font-semibold flex items-center justify-center shrink-0">
                  {i + 1}
                </span>
                {step}
              </li>
            ))}
          </ol>
          <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground mt-4 pt-3 border-t border-border/50">
            <Check className="w-3 h-3 text-success" /> Credited in USD, like every Vorta deposit
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

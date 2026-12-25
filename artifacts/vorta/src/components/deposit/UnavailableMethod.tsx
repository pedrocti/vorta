import { useEffect, useState } from "react";
import { CreditCard, Landmark, Loader2, Globe2, Coins, Store } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

// Shown when a user picks a deposit method Vorta can't offer yet. It has no
// input fields: nothing is typed, sent or stored.
type Kind = "card" | "bank";

const COPY: Record<Kind, { title: string; noun: string; icon: React.ElementType }> = {
  card: { title: "Card deposits", noun: "card deposits", icon: CreditCard },
  bank: { title: "Bank transfer deposits", noun: "bank transfer deposits", icon: Landmark },
};

const CHECK_MS = 1200;

export function UnavailableMethod({ kind, onChoose }: { kind: Kind; onChoose: (m: "crypto" | "merchant") => void }) {
  const [checking, setChecking] = useState(true);
  const c = COPY[kind];

  useEffect(() => {
    setChecking(true);
    const t = setTimeout(() => setChecking(false), CHECK_MS);
    return () => clearTimeout(t);
  }, [kind]);

  return (
    <Card className="bg-card/50 backdrop-blur-sm border-border/50">
      <CardContent className="p-8 sm:p-10">
        {checking ? (
          <div className="flex flex-col items-center justify-center gap-3 py-8" role="status" aria-live="polite">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
            <div className="text-[13px] text-muted-foreground">Checking availability in your region…</div>
          </div>
        ) : (
          <div className="max-w-md mx-auto text-center space-y-5 page-enter" role="status" aria-live="polite">
            <div className="relative mx-auto w-14 h-14">
              <div className="w-14 h-14 rounded-2xl bg-muted/50 border border-border/60 flex items-center justify-center">
                <c.icon className="w-6 h-6 text-foreground" strokeWidth={1.5} />
              </div>
              <div className="absolute -bottom-1.5 -right-1.5 w-6 h-6 rounded-full bg-card border border-border flex items-center justify-center">
                <Globe2 className="w-3.5 h-3.5 text-muted-foreground" />
              </div>
            </div>
            <div className="space-y-2">
              <h2 className="text-lg font-semibold tracking-tight text-foreground">
                {c.title} aren't available in your region yet
              </h2>
              <p className="text-sm text-muted-foreground leading-relaxed">
                We're bringing {c.noun} to more countries with licensed partners. You'll be among the first to know when they arrive.
                In the meantime, you can deposit with crypto or through a merchant.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2 justify-center pt-1">
              <Button onClick={() => onChoose("crypto")}>
                <Coins className="w-4 h-4 mr-1.5" /> Deposit with crypto
              </Button>
              <Button variant="outline" onClick={() => onChoose("merchant")}>
                <Store className="w-4 h-4 mr-1.5" /> Use a merchant
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

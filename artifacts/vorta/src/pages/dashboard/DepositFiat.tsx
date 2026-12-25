import { Link, useLocation } from "wouter";
import { ArrowLeft, GraduationCap, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function DepositFiat() {
  const [, setLocation] = useLocation();
  return (
    <div className="space-y-6 page-enter max-w-2xl mx-auto">
      <Button variant="ghost" size="sm" asChild className="-ml-2">
        <Link href="/deposit/crypto"><ArrowLeft className="w-4 h-4 mr-1" />Back</Link>
      </Button>
      <Card className="bg-card/50 backdrop-blur-sm border-border/50">
        <CardContent className="p-8 space-y-5">
          <div className="flex justify-center">
            <div className="w-12 h-12 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center">
              <ShieldCheck className="w-6 h-6 text-primary" />
            </div>
          </div>
          <div className="text-center space-y-2">
            <h2 className="text-xl font-semibold tracking-tight">
              Vorta is a blockchain-native bank
            </h2>
            <p className="text-sm text-muted-foreground leading-relaxed max-w-md mx-auto">
              We don't take fiat deposits because self-custody starts with using crypto.
              Learning to send and receive on-chain is the single best defense against fraud —
              once you know it, no one can trick you.
            </p>
          </div>
          <div className="rounded-lg border border-border/60 bg-secondary/20 p-4 text-sm leading-relaxed">
            <span className="font-medium">Need EUR, USD, or GBP value?</span>{" "}
            Buy USDT from a P2P exchange like Binance P2P or Bybit P2P, then deposit it here.
            The same on-chain skills protect you on every other crypto platform too.
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <Button variant="outline" className="flex-1" onClick={() => setLocation("/coming-soon")}>
              <GraduationCap className="w-4 h-4 mr-1.5" />Learn how
            </Button>
            <Button className="flex-1" onClick={() => setLocation("/deposit/crypto")}>
              Deposit crypto instead
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

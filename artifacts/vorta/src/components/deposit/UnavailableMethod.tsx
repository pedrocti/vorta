import { CreditCard, Bank, GlobeHemisphereWest, CurrencyBtc, Storefront } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { IconChip, surface } from "@/components/home/HomeParts";
import { useBeeNavigate } from "@/components/deposit/BeeLoader";
import { methodById } from "@/components/deposit/DepositParts";
import { cn } from "@/lib/utils";

// Shown for a deposit method VortaHive can't offer yet. It has no input
// fields: nothing is typed, sent or stored.
type Kind = "card" | "bank";

const COPY: Record<Kind, { title: string; noun: string; icon: typeof CreditCard }> = {
  card: { title: "Card deposits", noun: "card deposits", icon: CreditCard },
  bank: { title: "Bank transfer deposits", noun: "bank transfer deposits", icon: Bank },
};

export function UnavailableMethod({ kind }: { kind: Kind }) {
  const { go, loader } = useBeeNavigate();
  const c = COPY[kind];
  const crypto = methodById("crypto");
  const merchant = methodById("merchant");

  return (
    <div className={cn(surface, "p-7 sm:p-9")}>
      <div className="max-w-md mx-auto text-center space-y-5" role="status" aria-live="polite">
        <div className="relative mx-auto w-fit">
          <IconChip icon={c.icon} tone="muted" size={60} />
          <span className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[hsl(220_9%_12%)] ring-1 ring-white/10 flex items-center justify-center text-muted-foreground">
            <GlobeHemisphereWest size={15} weight="duotone" />
          </span>
        </div>
        <div className="space-y-2">
          <h2 className="text-[18px] font-semibold tracking-[-0.01em] text-foreground">
            {c.title} aren't available in your region yet
          </h2>
          <p className="text-[13.5px] text-muted-foreground leading-relaxed">
            We're bringing {c.noun} to more countries with licensed partners. You'll be among the first to know when they arrive.
            In the meantime, you can deposit with crypto or through a merchant.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 justify-center pt-1">
          <Button className="rounded-full" onClick={() => go(crypto.href, crypto.opening)}>
            <CurrencyBtc size={17} weight="duotone" className="mr-1.5" /> Deposit with crypto
          </Button>
          <Button variant="outline" className="rounded-full" onClick={() => go(merchant.href, merchant.opening)}>
            <Storefront size={17} weight="duotone" className="mr-1.5" /> Use a merchant
          </Button>
        </div>
      </div>
      {loader}
    </div>
  );
}

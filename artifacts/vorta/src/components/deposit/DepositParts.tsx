import { Link } from "wouter";
import { ArrowLeft, CurrencyBtc, Storefront, CreditCard, Bank, type Icon } from "@phosphor-icons/react";

export type DepositMethod = "crypto" | "merchant" | "card" | "bank";

export const DEPOSIT_METHODS: {
  id: DepositMethod; title: string; sub: string; icon: Icon; href: string; opening: string;
}[] = [
  { id: "crypto", title: "Crypto", sub: "Send USDT, BTC and more from any wallet", icon: CurrencyBtc, href: "/deposit/crypto", opening: "Opening crypto deposit" },
  { id: "merchant", title: "Merchant", sub: "Pay a verified merchant, we credit you", icon: Storefront, href: "/deposit/merchant", opening: "Opening merchant deposit" },
  { id: "card", title: "Card", sub: "Debit or credit card", icon: CreditCard, href: "/deposit/card", opening: "Opening card deposit" },
  { id: "bank", title: "Bank transfer", sub: "Transfer from your bank account", icon: Bank, href: "/deposit/bank", opening: "Opening bank transfer" },
];

export function methodById(id: DepositMethod) {
  return DEPOSIT_METHODS.find((m) => m.id === id)!;
}

/*
  Top of every deposit step: a round back button, the step's title and a short
  line under it. `back` is where the button goes.
*/
export function StepHeader({ back, title, sub, backLabel = "Back to deposit options" }: {
  back: string; title: string; sub?: string; backLabel?: string;
}) {
  return (
    <div className="flex items-start gap-3.5 mb-6">
      <Link
        href={back}
        aria-label={backLabel}
        className="mt-0.5 inline-flex w-11 h-11 shrink-0 items-center justify-center rounded-full bg-[hsl(220_9%_15%)] ring-1 ring-inset ring-white/[0.07] text-foreground hover:text-primary hover:ring-primary/40 transition-colors"
      >
        <ArrowLeft size={20} weight="bold" />
      </Link>
      <div className="min-w-0">
        <h1 className="text-[22px] sm:text-[24px] font-semibold tracking-[-0.02em] text-foreground leading-tight">{title}</h1>
        {sub && <p className="text-[13.5px] text-muted-foreground mt-1 leading-snug">{sub}</p>}
      </div>
    </div>
  );
}

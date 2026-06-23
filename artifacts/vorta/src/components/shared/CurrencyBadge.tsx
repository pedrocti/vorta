import { cn } from "@/lib/utils";

interface CurrencyBadgeProps {
  currency: string;
  className?: string;
}

const currencyColors: Record<string, string> = {
  USDT: "bg-[#26A17B]",
  NGN: "bg-[#008751]",
  USD: "bg-[#85bb65]",
  GBP: "bg-[#C8102E]",
};

export function CurrencyBadge({ currency, className }: CurrencyBadgeProps) {
  const dotColor = currencyColors[currency] || "bg-primary";

  return (
    <div className={cn("flex items-center gap-1.5 px-2 py-1 rounded-md bg-secondary text-xs font-medium text-secondary-foreground border border-border", className)}>
      <div className={cn("w-2 h-2 rounded-full", dotColor)} />
      {currency}
    </div>
  );
}

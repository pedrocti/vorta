import { cn } from "@/lib/utils";

interface CurrencyBadgeProps {
  currency: string;
  className?: string;
  size?: "sm" | "md";
}

const dotColors: Record<string, string> = {
  USDT: "bg-[#26A17B]",
  EUR:  "bg-[#10B981]",
  USD:  "bg-[#3B82F6]",
  GBP:  "bg-[#A855F7]",
};

export function CurrencyBadge({ currency, className, size = "sm" }: CurrencyBadgeProps) {
  const dot = dotColors[currency] || "bg-foreground";
  const sizes = {
    sm: "h-6 px-2 text-[11px] gap-1.5",
    md: "h-7 px-2.5 text-xs gap-2",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full font-medium",
        "bg-muted/50 text-foreground/85 border border-border/60",
        sizes[size],
        className,
      )}
    >
      <span className={cn("w-1.5 h-1.5 rounded-full", dot)} />
      {currency}
    </span>
  );
}

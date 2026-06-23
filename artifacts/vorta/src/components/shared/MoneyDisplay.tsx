import { cn } from "@/lib/utils";
import { formatNumber, currencySymbol } from "@/lib/money";

type Size = "sm" | "md" | "lg" | "xl" | "hero";

interface MoneyDisplayProps {
  value: string | number;
  currency: string;
  size?: Size;
  showSign?: boolean;
  showCurrency?: boolean;
  splitDecimals?: boolean;
  className?: string;
}

const sizeStyles: Record<Size, { wrap: string; symbol: string; decimal: string }> = {
  sm:   { wrap: "text-[13px] font-normal",                           symbol: "text-[11px]",  decimal: "" },
  md:   { wrap: "text-sm font-normal",                               symbol: "text-xs",      decimal: "" },
  lg:   { wrap: "text-xl font-medium tracking-tight",                symbol: "text-base",    decimal: "text-[0.7em] opacity-70" },
  xl:   { wrap: "text-2xl font-medium tracking-tight",               symbol: "text-lg",      decimal: "text-[0.65em] opacity-70" },
  hero: { wrap: "text-[34px] md:text-[42px] font-medium leading-none tracking-[-0.02em]", symbol: "text-[0.55em]", decimal: "text-[0.55em] opacity-65" },
};

export function MoneyDisplay({
  value, currency, size = "md",
  showSign = false, showCurrency = true,
  splitDecimals = true,
  className,
}: MoneyDisplayProps) {
  const numValue = typeof value === "string" ? parseFloat(value) : value;
  const isPositive = numValue > 0;
  const isNegative = numValue < 0;

  const signColor = showSign
    ? (isPositive ? "text-success" : isNegative ? "text-danger" : "")
    : "";

  const symbol = currencySymbol(currency);
  const formatted = formatNumber(value, currency);
  const styles = sizeStyles[size];

  // Split integer and decimal parts
  let intPart = formatted;
  let decPart = "";
  if (splitDecimals && formatted.includes(".")) {
    const dotIdx = formatted.indexOf(".");
    intPart = formatted.slice(0, dotIdx);
    decPart = formatted.slice(dotIdx);
  }

  return (
    <span className={cn(
      "font-mono tabular-nums inline-flex items-baseline gap-[0.1em] text-foreground",
      styles.wrap, signColor, className,
    )}>
      {showSign && (isNegative ? "−" : isPositive ? "+" : "")}
      {showCurrency && symbol && (
        <span className={cn("font-normal opacity-50", styles.symbol)}>{symbol}</span>
      )}
      <span>{intPart}</span>
      {decPart && (
        <span className={cn(styles.decimal, "font-normal")}>{decPart}</span>
      )}
    </span>
  );
}

import { cn } from "@/lib/utils";
import { formatMoney } from "@/lib/money";

interface MoneyDisplayProps {
  value: string | number;
  currency: string;
  size?: "sm" | "md" | "lg" | "xl";
  showSign?: boolean;
  className?: string;
}

export function MoneyDisplay({ value, currency, size = "md", showSign = false, className }: MoneyDisplayProps) {
  const numValue = typeof value === "string" ? parseFloat(value) : value;
  const isPositive = numValue > 0;
  const isNegative = numValue < 0;

  const sizeClasses = {
    sm: "text-sm",
    md: "text-base",
    lg: "text-2xl font-semibold",
    xl: "text-4xl font-bold tracking-tight",
  };

  const colorClass = showSign ? (isPositive ? "text-success" : isNegative ? "text-danger" : "text-foreground") : "text-foreground";

  return (
    <div className={cn("font-mono font-medium", sizeClasses[size], colorClass, className)}>
      {showSign && isPositive && "+"}
      {formatMoney(value, currency)}
    </div>
  );
}

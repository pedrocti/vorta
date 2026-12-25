import { useId } from "react";
import { cn } from "@/lib/utils";

type Props = {
  size?: "sm" | "md" | "lg";
  /** Show "VortaHive" beside the mark (default). */
  showWordmark?: boolean;
  className?: string;
};

/** VortaHive brand: the gold VH hexagon mark. */
export function VortaLogo({ size = "md", showWordmark = true, className }: Props) {
  const mark = size === "sm" ? 24 : size === "lg" ? 40 : 30;
  const text = size === "sm" ? "text-[17px]" : size === "lg" ? "text-[26px]" : "text-[21px]";
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <VortaMark size={mark} />
      {showWordmark && (
        <span className={cn("font-extrabold tracking-[-0.05em] leading-none whitespace-nowrap", text)}>
          <span className="text-foreground">Vorta</span>
          <span className="text-primary">Hive</span>
        </span>
      )}
    </div>
  );
}

// The VH monogram inside a hexagon (same geometry as public/logo-mark.svg).
const VH =
  "M48 1L0 25V78L47.5 101.5L38 83L12.5 70.25V32.75L48 15ZM18.5 33.5H25.5L48.5 68V87L18.5 42.5ZM52.5 1.25L66.25 8.1V94.9L52.5 101.75ZM62 45.55L90 38.6V51.6L62 58.55ZM86.5 18.25L100 25V78L73 91.5V77.5L86.5 70.75Z";

export function VortaMark({ size = 32, className }: { size?: number; className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg width={size} height={size * 1.03} viewBox="0 0 100 103" className={className} role="img" aria-label="VortaHive">
      <defs>
        <linearGradient id={`${id}-g`} gradientUnits="userSpaceOnUse" x1="10" y1="0" x2="90" y2="103">
          <stop offset="0" stopColor="#FFE6A1" />
          <stop offset="0.45" stopColor="#F3B947" />
          <stop offset="1" stopColor="#DA8F21" />
        </linearGradient>
      </defs>
      <path d={VH} fill={`url(#${id}-g)`} />
    </svg>
  );
}

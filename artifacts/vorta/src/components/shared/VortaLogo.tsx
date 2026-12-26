import { useId } from "react";
import { cn } from "@/lib/utils";

type Props = {
  size?: "sm" | "md" | "lg";
  /** Show "VORTA" beside the mark (default). */
  showWordmark?: boolean;
  className?: string;
};

/** Vorta brand: the gold Rising V mark. */
export function VortaLogo({ size = "md", showWordmark = true, className }: Props) {
  const mark = size === "sm" ? 24 : size === "lg" ? 40 : 30;
  const text = size === "sm" ? "text-[17px]" : size === "lg" ? "text-[26px]" : "text-[21px]";
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <VortaMark size={mark} />
      {showWordmark && (
        <span className={cn("font-extrabold tracking-[0.06em] leading-none whitespace-nowrap", text)}>
          <span className="text-foreground">VORTA</span>
        </span>
      )}
    </div>
  );
}

// The Rising V: a V whose right arm climbs into an arrow (same geometry as public/logo-mark.svg).
const MARK =
  "M84.95 6.00 54.78 22.44 63.73 27.24 44.40 63.34 30.33 21.66 12.03 21.66 36.44 94.00 47.64 94.00 79.02 35.43 87.97 40.22Z";

export function VortaMark({ size = 32, className }: { size?: number; className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={className} role="img" aria-label="Vorta">
      <defs>
        <linearGradient id={`${id}-g`} gradientUnits="userSpaceOnUse" x1="10" y1="0" x2="90" y2="100">
          <stop offset="0" stopColor="#FFE6A1" />
          <stop offset="0.45" stopColor="#F3B947" />
          <stop offset="1" stopColor="#DA8F21" />
        </linearGradient>
      </defs>
      <path d={MARK} fill={`url(#${id}-g)`} />
    </svg>
  );
}

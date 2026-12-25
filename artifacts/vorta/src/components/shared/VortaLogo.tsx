import { useId } from "react";
import { cn } from "@/lib/utils";

type Props = {
  size?: "sm" | "md" | "lg";
  showWordmark?: boolean;
  className?: string;
};

/**
 * VortaHive brand: the nested gold hexagon and the "VortaHive" wordmark,
 * matching the public site (thevorta.com).
 */
export function VortaLogo({ size = "md", showWordmark = true, className }: Props) {
  const mark = size === "sm" ? 22 : size === "lg" ? 32 : 26;
  const text = size === "sm" ? "text-[17px]" : size === "lg" ? "text-[24px]" : "text-[20px]";
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <VortaMark size={mark} />
      {showWordmark && (
        <span className={cn("font-extrabold tracking-[-0.05em] leading-none whitespace-nowrap", text)}>
          <span className="text-foreground">Vorta</span>
          <span className="text-foreground/75">Hive</span>
        </span>
      )}
    </div>
  );
}

const HEX = "M50 2 L92 26 L92 74 L50 98 L8 74 L8 26 Z";

export function VortaMark({ size = 26, className }: { size?: number; className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg width={size} height={size * 1.12} viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet"
      className={className} role="img" aria-label="VortaHive">
      <defs>
        <linearGradient id={`${id}-g`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffe6a1" />
          <stop offset="0.55" stopColor="#da8f21" />
          <stop offset="1" stopColor="#f9cc62" />
        </linearGradient>
      </defs>
      <path d={HEX} fill={`url(#${id}-g)`} />
      <path d={HEX} fill="#17181b" transform="translate(50 50) scale(0.8) translate(-50 -50)" />
      <path d={HEX} fill="#f3b947" transform="translate(50 50) scale(0.52) translate(-50 -50)" />
      <path d={HEX} fill="#17181b" transform="translate(50 50) scale(0.3) translate(-50 -50)" />
    </svg>
  );
}

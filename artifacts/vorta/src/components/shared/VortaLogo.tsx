import { cn } from "@/lib/utils";

type Props = {
  size?: "sm" | "md" | "lg";
  showWordmark?: boolean;
  className?: string;
};

/**
 * Vorta brand mark + wordmark.
 * The "V" is a hairline-stroke sculpted emblem — quiet, institutional.
 * The wordmark is letter-spaced small-caps in a heavier weight.
 */
export function VortaLogo({ size = "md", showWordmark = true, className }: Props) {
  const dims = size === "sm" ? 22 : size === "lg" ? 30 : 26;
  const wordmarkSize = size === "sm" ? "text-[13px]" : size === "lg" ? "text-[17px]" : "text-[15px]";

  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <VortaMark size={dims} />
      {showWordmark && (
        <span className={cn(
          "font-semibold tracking-[0.22em] uppercase text-foreground leading-none",
          wordmarkSize,
        )}>
          Vorta
        </span>
      )}
    </div>
  );
}

function VortaMark({ size }: { size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Vorta"
    >
      {/* Subtle background shape — square with beveled corners, hairline cyan stroke */}
      <path
        d="M6 4 L34 4 L36 6 L36 34 L34 36 L6 36 L4 34 L4 6 Z"
        stroke="hsl(var(--primary))"
        strokeWidth="0.9"
        strokeOpacity="0.35"
        fill="none"
      />
      {/* Custom V — two hairline strokes converging with a subtle inner detail */}
      <path
        d="M10 11 L20 30 L30 11"
        stroke="hsl(var(--primary))"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      {/* Inner accent — the "point" of the V, adds craft */}
      <circle cx="20" cy="30" r="0.9" fill="hsl(var(--primary))" />
    </svg>
  );
}

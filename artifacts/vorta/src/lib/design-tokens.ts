// Source of truth for design values used outside Tailwind utilities.
// Token values mirror CSS variables in src/index.css (HSL component form).
// For Tailwind usage, prefer the utility class names (bg-card, text-foreground, etc).

export const tokens = {
  color: {
    background:      "240 8% 5%",
    foreground:      "0 0% 96%",
    card:            "240 7% 9%",
    border:          "240 5% 16%",
    muted:           "240 5% 14%",
    mutedForeground: "240 4% 62%",
    primary:         "160 84% 42%",   // refined emerald
    success:         "160 84% 42%",
    warning:         "35 90% 55%",
    danger:          "0 72% 58%",
    info:            "199 89% 60%",
  },
  font: {
    sans: "'Geist', system-ui, sans-serif",
    mono: "'Geist Mono', 'SF Mono', monospace",
  },
  radius: { sm: 6, md: 8, lg: 12, xl: 16 },
} as const;

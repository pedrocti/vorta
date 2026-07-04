import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

interface CountdownTimerProps {
  expiresAt: string | Date;
  onExpire?: () => void;
  className?: string;
}

function formatRemaining(ms: number): string {
  if (ms <= 0) return "00:00";
  const totalSeconds = Math.floor(ms / 1000);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function CountdownTimer({ expiresAt, onExpire, className }: CountdownTimerProps) {
  const target = typeof expiresAt === "string" ? new Date(expiresAt).getTime() : expiresAt.getTime();
  const [remaining, setRemaining] = useState(target - Date.now());

  useEffect(() => {
    const tick = () => {
      const next = target - Date.now();
      setRemaining(next);
      if (next <= 0 && onExpire) onExpire();
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [target, onExpire]);

  const expired = remaining <= 0;
  const lowTime = remaining > 0 && remaining < 5 * 60 * 1000;

  return (
    <span
      className={cn(
        "font-mono tabular-nums text-base font-medium",
        expired && "text-danger",
        lowTime && "text-warning",
        !expired && !lowTime && "text-foreground",
        className,
      )}
    >
      {formatRemaining(remaining)}
    </span>
  );
}

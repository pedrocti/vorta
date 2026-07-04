import { AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export function FormError({ message, className }: { message?: string | null; className?: string }) {
  if (!message) return null;
  return (
    <div
      className={cn(
        "flex items-start gap-2.5 rounded-lg border border-danger/30 bg-danger/5 px-3 py-2.5",
        className
      )}
      role="alert"
    >
      <AlertCircle className="w-4 h-4 text-danger shrink-0 mt-0.5" strokeWidth={2} />
      <p className="text-[12.5px] text-danger leading-relaxed">{message}</p>
    </div>
  );
}

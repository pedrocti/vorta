import { useState, forwardRef } from "react";
import { Eye, EyeOff, Check, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Props = React.ComponentProps<typeof Input> & {
  value?: string;
  showStrength?: boolean;
  label?: string;
  hint?: string;
};

export const PasswordField = forwardRef<HTMLInputElement, Props>(
  ({ value = "", showStrength = false, label, hint, className, ...rest }, ref) => {
    const [visible, setVisible] = useState(false);
    return (
      <div className="space-y-1.5">
        {label && (
          <label className="text-[11px] font-medium text-foreground/85 tracking-tight">
            {label}
          </label>
        )}
        <div className="relative">
          <Input
            ref={ref}
            type={visible ? "text" : "password"}
            value={value}
            className={cn("bg-background/50 h-11 pr-10", className)}
            autoComplete={rest.autoComplete ?? "current-password"}
            {...rest}
          />
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
            aria-label={visible ? "Hide password" : "Show password"}
            tabIndex={-1}
          >
            {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
        {hint && !showStrength && (
          <p className="text-[11px] text-muted-foreground/80">{hint}</p>
        )}
        {showStrength && value.length > 0 && <StrengthChecklist value={value} />}
      </div>
    );
  }
);
PasswordField.displayName = "PasswordField";

const RULES = [
  { label: "At least 10 characters", test: (p: string) => p.length >= 10 },
  { label: "One uppercase letter",   test: (p: string) => /[A-Z]/.test(p) },
  { label: "One lowercase letter",   test: (p: string) => /[a-z]/.test(p) },
  { label: "One number",             test: (p: string) => /[0-9]/.test(p) },
  { label: "One symbol (! @ # $ etc)", test: (p: string) => /[^A-Za-z0-9]/.test(p) },
];

function StrengthChecklist({ value }: { value: string }) {
  return (
    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1 pt-1.5">
      {RULES.map((rule) => {
        const passes = rule.test(value);
        return (
          <li
            key={rule.label}
            className={cn(
              "flex items-center gap-1.5 text-[10.5px] transition-colors",
              passes ? "text-emerald-500/90" : "text-muted-foreground/60"
            )}
          >
            {passes ? (
              <Check className="w-3 h-3 shrink-0" strokeWidth={2.5} />
            ) : (
              <X className="w-3 h-3 shrink-0 opacity-50" strokeWidth={2.5} />
            )}
            <span>{rule.label}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function passwordMeetsRequirements(p: string): boolean {
  return RULES.every((r) => r.test(p));
}

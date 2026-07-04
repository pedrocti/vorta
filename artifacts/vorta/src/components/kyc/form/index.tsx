import { ReactNode, ChangeEvent } from "react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

// ============================================================================
// Field wrapper — label + optional hint + optional error underneath
// ============================================================================
export function Field({ label, hint, error, required, children }: {
  label: string; hint?: string; error?: string | null; required?: boolean; children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground block">
        {label}{required && <span className="text-danger ml-0.5">*</span>}
      </label>
      {children}
      {hint && !error && <div className="text-[11px] text-muted-foreground">{hint}</div>}
      {error && <div className="text-[11px] text-danger">{error}</div>}
    </div>
  );
}

// ============================================================================
// Text input
// ============================================================================
export function TextField({
  label, value, onChange, hint, error, required, placeholder, type = "text", mono, inputMode, maxLength, autoComplete,
}: {
  label: string;
  value: string | null | undefined;
  onChange: (v: string) => void;
  hint?: string; error?: string | null; required?: boolean;
  placeholder?: string; type?: string; mono?: boolean;
  inputMode?: "text" | "numeric" | "decimal" | "tel" | "email" | "url";
  maxLength?: number; autoComplete?: string;
}) {
  return (
    <Field label={label} hint={hint} error={error} required={required}>
      <Input
        type={type}
        value={value ?? ""}
        onChange={(e: ChangeEvent<HTMLInputElement>) => onChange(e.target.value)}
        placeholder={placeholder}
        inputMode={inputMode}
        maxLength={maxLength}
        autoComplete={autoComplete}
        className={cn(mono && "font-mono")}
      />
    </Field>
  );
}

// ============================================================================
// Textarea input
// ============================================================================
export function TextareaField({
  label, value, onChange, hint, error, required, placeholder, rows = 3,
}: {
  label: string;
  value: string | null | undefined;
  onChange: (v: string) => void;
  hint?: string; error?: string | null; required?: boolean;
  placeholder?: string; rows?: number;
}) {
  return (
    <Field label={label} hint={hint} error={error} required={required}>
      <Textarea
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        rows={rows}
      />
    </Field>
  );
}

// ============================================================================
// Select dropdown
// ============================================================================
export function SelectField<T extends string>({
  label, value, onChange, options, hint, error, required, placeholder,
}: {
  label: string;
  value: T | null | undefined;
  onChange: (v: T) => void;
  options: readonly { value: T; label: string }[];
  hint?: string; error?: string | null; required?: boolean; placeholder?: string;
}) {
  return (
    <Field label={label} hint={hint} error={error} required={required}>
      <Select value={value ?? ""} onValueChange={(v) => onChange(v as T)}>
        <SelectTrigger>
          <SelectValue placeholder={placeholder ?? "Select…"} />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

// ============================================================================
// Checkbox (agree-style) — with linkable label content
// ============================================================================
export function CheckboxField({
  checked, onChange, error, children,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1">
      <label className="flex items-start gap-2.5 cursor-pointer group">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className={cn(
            "mt-0.5 h-4 w-4 rounded border-border/60 bg-secondary/30 accent-primary shrink-0 cursor-pointer",
            error && "ring-2 ring-danger/40",
          )}
        />
        <span className="text-sm text-foreground/90 leading-snug">{children}</span>
      </label>
      {error && <div className="text-[11px] text-danger ml-6">{error}</div>}
    </div>
  );
}

// ============================================================================
// Radio group — horizontal
// ============================================================================
export function RadioGroupField<T extends string>({
  label, value, onChange, options, hint, error, required,
}: {
  label: string;
  value: T | null | undefined;
  onChange: (v: T) => void;
  options: readonly { value: T; label: string; hint?: string }[];
  hint?: string; error?: string | null; required?: boolean;
}) {
  return (
    <Field label={label} hint={hint} error={error} required={required}>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {options.map((o) => {
          const selected = value === o.value;
          return (
            <button
              key={o.value}
              type="button"
              onClick={() => onChange(o.value)}
              className={cn(
                "text-left rounded-lg border p-3 transition-all",
                selected
                  ? "border-primary ring-2 ring-primary/30 bg-primary/5"
                  : "border-border/50 bg-secondary/10 hover:border-border hover:bg-secondary/20",
              )}
            >
              <div className="text-sm font-medium">{o.label}</div>
              {o.hint && <div className="text-[11px] text-muted-foreground mt-0.5">{o.hint}</div>}
            </button>
          );
        })}
      </div>
    </Field>
  );
}

// ============================================================================
// Card wrapper for step content (visual grouping)
// ============================================================================
export function StepCard({ title, description, children }: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <div className="bg-card/50 backdrop-blur-sm border border-border/50 rounded-2xl p-5 sm:p-6 space-y-5">
      <div>
        <h2 className="text-base sm:text-lg font-semibold tracking-tight">{title}</h2>
        {description && <p className="text-xs text-muted-foreground mt-1">{description}</p>}
      </div>
      {children}
    </div>
  );
}

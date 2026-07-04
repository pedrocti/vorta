import { AlertTriangle } from "lucide-react";
import { StepCard, TextField, RadioGroupField } from "../form";
import type { KycProfile } from "@workspace/api-client-react";

const TAX_RESIDENCY_OPTIONS = [
  { value: "US" as const, label: "United States", hint: "SSN or ITIN required" },
  { value: "UK" as const, label: "United Kingdom", hint: "National Insurance Number" },
  { value: "OTHER" as const, label: "Other country", hint: "Local Tax ID Number" },
];

interface Step3Props {
  profile: KycProfile;
  onChange: (patch: Partial<KycProfile> & { taxId?: string }) => void;
  taxIdDraft: string;
  setTaxIdDraft: (v: string) => void;
}

export function Step3TaxResidency({ profile, onChange, taxIdDraft, setTaxIdDraft }: Step3Props) {
  const jurisdiction = profile.primaryTaxResidency;
  const hasStoredTaxId = !!profile.taxIdLast4;

  // Field-specific labels/hints based on jurisdiction
  const taxIdConfig = {
    US: {
      label: "Social Security Number (SSN) or ITIN",
      placeholder: "XXX-XX-XXXX",
      hint: "Required under USA PATRIOT Act CIP rules. Encrypted at rest.",
      inputMode: "numeric" as const,
      maxLength: 11,
    },
    UK: {
      label: "National Insurance Number",
      placeholder: "QQ 12 34 56 C",
      hint: "9 characters: 2 letters, 6 digits, 1 letter. Encrypted at rest.",
      inputMode: "text" as const,
      maxLength: 13,
    },
    OTHER: {
      label: "Tax Identification Number (TIN)",
      placeholder: "Enter your local TIN",
      hint: "Required under FATCA/CRS reporting. Encrypted at rest.",
      inputMode: "text" as const,
      maxLength: 40,
    },
  };

  const cfg = jurisdiction ? taxIdConfig[jurisdiction] : null;

  return (
    <StepCard
      title="Tax residency"
      description="US and UK regulators require us to collect your tax identification. Your data is encrypted."
    >
      <RadioGroupField
        label="Primary tax residency"
        required
        value={profile.primaryTaxResidency}
        onChange={(v) => onChange({ primaryTaxResidency: v })}
        options={TAX_RESIDENCY_OPTIONS}
      />

      {jurisdiction && cfg && (
        <div className="rounded-lg border border-primary/30 bg-primary/5 p-4 space-y-3">
          <div className="flex items-start gap-2">
            <div className="w-6 h-6 rounded-full bg-primary/10 border border-primary/30 flex items-center justify-center text-primary text-xs font-semibold shrink-0">
              🔒
            </div>
            <div className="text-xs text-foreground/80 leading-relaxed">
              <span className="font-medium text-foreground">Your tax ID is encrypted end-to-end.</span>{" "}
              It's stored using AES-256-GCM and only decrypted by authorized staff on demand,
              with every access audit-logged. It never appears in logs or backups in plaintext.
            </div>
          </div>

          <TextField
            label={cfg.label}
            required
            value={taxIdDraft}
            onChange={setTaxIdDraft}
            placeholder={hasStoredTaxId ? `Currently: ***${profile.taxIdLast4}` : cfg.placeholder}
            hint={hasStoredTaxId
              ? `Currently on file (last 4: ${profile.taxIdLast4}). Leave blank to keep, or enter a new value to replace.`
              : cfg.hint}
            inputMode={cfg.inputMode}
            maxLength={cfg.maxLength}
            mono
            autoComplete="off"
          />
        </div>
      )}

      <div className="rounded-lg border border-warning/30 bg-warning/5 p-3 flex items-start gap-2.5 text-xs text-foreground/85">
        <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" />
        <div>
          <div className="font-medium mb-0.5">Additional tax residencies (CRS)</div>
          <div className="text-muted-foreground">
            If you are tax-resident in more than one country, additional disclosure may be required
            under CRS (Common Reporting Standard). We will contact you separately if this applies to you.
          </div>
        </div>
      </div>
    </StepCard>
  );
}

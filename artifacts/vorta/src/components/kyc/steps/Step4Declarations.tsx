import { StepCard, CheckboxField, TextareaField, RadioGroupField } from "../form";
import type { KycProfile } from "@workspace/api-client-react";

interface Step4Props {
  profile: KycProfile;
  onChange: (patch: Partial<KycProfile> & { taxId?: string }) => void;
}

const YES_NO_OPTIONS = [
  { value: "YES" as const, label: "Yes" },
  { value: "NO" as const, label: "No" },
];

export function Step4Declarations({ profile, onChange }: Step4Props) {
  const isPepValue: "YES" | "NO" | null = profile.isPep === true ? "YES" : profile.isPep === false ? "NO" : null;
  const isSanctionedValue: "YES" | "NO" | null = profile.isSanctioned === true ? "YES" : profile.isSanctioned === false ? "NO" : null;
  const isBeneficialOwnerValue: "YES" | "NO" | null = profile.isBeneficialOwner === true ? "YES" : profile.isBeneficialOwner === false ? "NO" : null;

  return (
    <StepCard
      title="Declarations & consents"
      description="Answer honestly. False statements may constitute criminal offenses."
    >
      <div className="space-y-5">
        <RadioGroupField
          label="Are you a Politically Exposed Person (PEP)?"
          required
          hint="A PEP is someone entrusted with a prominent public function, or a family member/close associate of such a person."
          value={isPepValue}
          onChange={(v) => onChange({ isPep: v === "YES" })}
          options={YES_NO_OPTIONS}
        />
        {profile.isPep === true && (
          <TextareaField
            label="Please describe your PEP status"
            required
            value={profile.pepDetails}
            onChange={(v) => onChange({ pepDetails: v })}
            placeholder="Position held, jurisdiction, dates, and relationship if applicable"
            rows={3}
          />
        )}

        <RadioGroupField
          label="Are you or an immediate family member on any sanctions list?"
          required
          hint="Includes OFAC (US), HMT (UK), EU, UN sanctions lists."
          value={isSanctionedValue}
          onChange={(v) => onChange({ isSanctioned: v === "YES" })}
          options={YES_NO_OPTIONS}
        />
        {profile.isSanctioned === true && (
          <TextareaField
            label="Please provide details"
            required
            value={profile.sanctionedDetails}
            onChange={(v) => onChange({ sanctionedDetails: v })}
            rows={3}
          />
        )}

        <RadioGroupField
          label="Are you the beneficial owner of this account?"
          required
          hint="I.e., is this account for your own use, and are the funds yours?"
          value={isBeneficialOwnerValue}
          onChange={(v) => onChange({ isBeneficialOwner: v === "YES" })}
          options={YES_NO_OPTIONS}
        />
      </div>

      <div className="pt-4 border-t border-border/40 space-y-3">
        <div className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-3">Consents</div>

        <CheckboxField
          checked={!!profile.consentTermsAt}
          onChange={(v) => onChange({ consentTermsAt: (v ? new Date().toISOString() : null) as unknown as KycProfile["consentTermsAt"] })}
        >
          I agree to the <a href="/terms" className="text-primary hover:underline" target="_blank" rel="noreferrer">Terms of Service</a>.
        </CheckboxField>

        <CheckboxField
          checked={!!profile.consentPrivacyAt}
          onChange={(v) => onChange({ consentPrivacyAt: (v ? new Date().toISOString() : null) as unknown as KycProfile["consentPrivacyAt"] })}
        >
          I agree to the <a href="/privacy" className="text-primary hover:underline" target="_blank" rel="noreferrer">Privacy Policy</a>.
        </CheckboxField>

        <CheckboxField
          checked={!!profile.consentKycProcessingAt}
          onChange={(v) => onChange({ consentKycProcessingAt: (v ? new Date().toISOString() : null) as unknown as KycProfile["consentKycProcessingAt"] })}
        >
          I consent to Vorta processing my personal data for KYC/AML compliance, including verifying my identity, screening for sanctions, and retaining records per regulatory requirements.
        </CheckboxField>

        <CheckboxField
          checked={!!profile.consentRescreeningAt}
          onChange={(v) => onChange({ consentRescreeningAt: (v ? new Date().toISOString() : null) as unknown as KycProfile["consentRescreeningAt"] })}
        >
          I consent to periodic re-screening (e.g. sanctions lists, PEP databases) throughout the life of my account.
        </CheckboxField>

        <CheckboxField
          checked={!!profile.truthAttestationAt}
          onChange={(v) => onChange({ truthAttestationAt: (v ? new Date().toISOString() : null) as unknown as KycProfile["truthAttestationAt"] })}
        >
          <span className="font-medium">
            I declare that all information provided is true, accurate, and complete to the best of my knowledge, under penalty of perjury.
          </span>
        </CheckboxField>
      </div>
    </StepCard>
  );
}

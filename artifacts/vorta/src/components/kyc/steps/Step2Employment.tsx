import { StepCard, TextField, SelectField } from "../form";
import type { KycProfile } from "@workspace/api-client-react";

const EMPLOYMENT_STATUSES = [
  { value: "EMPLOYED", label: "Employed" },
  { value: "SELF_EMPLOYED", label: "Self-employed" },
  { value: "STUDENT", label: "Student" },
  { value: "RETIRED", label: "Retired" },
  { value: "UNEMPLOYED", label: "Unemployed" },
  { value: "OTHER", label: "Other" },
] as const;

const SOURCE_OF_FUNDS = [
  { value: "SALARY", label: "Salary" },
  { value: "BUSINESS_INCOME", label: "Business income" },
  { value: "INVESTMENTS", label: "Investment returns" },
  { value: "INHERITANCE", label: "Inheritance" },
  { value: "GIFT", label: "Gift" },
  { value: "SAVINGS", label: "Personal savings" },
  { value: "OTHER", label: "Other (please specify)" },
] as const;

const VOLUME_BANDS = [
  { value: "UNDER_1K", label: "Under $1,000" },
  { value: "1K_TO_10K", label: "$1,000 – $10,000" },
  { value: "10K_TO_50K", label: "$10,000 – $50,000" },
  { value: "50K_TO_250K", label: "$50,000 – $250,000" },
  { value: "OVER_250K", label: "Over $250,000" },
] as const;

const PURPOSES = [
  { value: "PERSONAL_INVESTMENT", label: "Personal investment" },
  { value: "TRADING", label: "Trading" },
  { value: "SAVINGS", label: "Long-term savings" },
  { value: "REMITTANCES", label: "Remittances/money transfer" },
  { value: "BUSINESS", label: "Business use" },
  { value: "OTHER", label: "Other (please specify)" },
] as const;

interface Step2Props {
  profile: KycProfile;
  onChange: (patch: Partial<KycProfile> & { taxId?: string }) => void;
}

export function Step2Employment({ profile, onChange }: Step2Props) {
  const showOtherFundsField = profile.sourceOfFunds === "OTHER";
  const showOtherPurposeField = profile.accountPurpose === "OTHER";
  const showEmployerField = profile.employmentStatus === "EMPLOYED" || profile.employmentStatus === "SELF_EMPLOYED";

  return (
    <StepCard
      title="Employment & finances"
      description="Help us understand your financial background. Required for regulatory risk assessment."
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <TextField
          label="Occupation"
          required
          value={profile.occupation}
          onChange={(v) => onChange({ occupation: v })}
          placeholder="e.g. Software engineer"
        />
        <SelectField
          label="Employment status"
          required
          value={profile.employmentStatus}
          onChange={(v) => onChange({ employmentStatus: v })}
          options={EMPLOYMENT_STATUSES}
        />
      </div>
      {showEmployerField && (
        <TextField
          label={profile.employmentStatus === "SELF_EMPLOYED" ? "Business/employer name" : "Employer name"}
          required
          value={profile.employerName}
          onChange={(v) => onChange({ employerName: v })}
          placeholder={profile.employmentStatus === "SELF_EMPLOYED" ? "Your business name" : "Company name"}
        />
      )}

      <div className="pt-2 border-t border-border/40">
        <div className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-3">Financial profile</div>
        <div className="space-y-4">
          <SelectField
            label="Source of funds"
            required
            value={profile.sourceOfFunds}
            onChange={(v) => onChange({ sourceOfFunds: v })}
            options={SOURCE_OF_FUNDS}
            hint="Where does the money you'll deposit come from?"
          />
          {showOtherFundsField && (
            <TextField
              label="Please specify"
              required
              value={profile.sourceOfFundsOther}
              onChange={(v) => onChange({ sourceOfFundsOther: v })}
              placeholder="Describe your source of funds"
            />
          )}
          <SelectField
            label="Estimated monthly transaction volume"
            required
            value={profile.monthlyVolumeBand}
            onChange={(v) => onChange({ monthlyVolumeBand: v })}
            options={VOLUME_BANDS}
            hint="Best estimate; helps us set appropriate limits."
          />
          <SelectField
            label="Purpose of account"
            required
            value={profile.accountPurpose}
            onChange={(v) => onChange({ accountPurpose: v })}
            options={PURPOSES}
          />
          {showOtherPurposeField && (
            <TextField
              label="Please specify"
              required
              value={profile.accountPurposeOther}
              onChange={(v) => onChange({ accountPurposeOther: v })}
              placeholder="Describe the account purpose"
            />
          )}
        </div>
      </div>
    </StepCard>
  );
}

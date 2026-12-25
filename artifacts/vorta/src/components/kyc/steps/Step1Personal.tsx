import { StepCard, TextField, SelectField } from "../form";
import type { KycProfile } from "@workspace/api-client-react";

// COMPLIANCE: Country list should ideally be an ISO 3166-1 alpha-2 lookup with
// screening against restricted jurisdictions. This is a starter list of ~50
// common countries — expand or replace with a proper country picker before launch.
const COUNTRIES = [
  { value: "US", label: "United States" }, { value: "GB", label: "United Kingdom" },
  { value: "CA", label: "Canada" }, { value: "AU", label: "Australia" },
  { value: "NG", label: "Nigeria" }, { value: "IN", label: "India" },
  { value: "DE", label: "Germany" }, { value: "FR", label: "France" },
  { value: "ES", label: "Spain" }, { value: "IT", label: "Italy" },
  { value: "NL", label: "Netherlands" }, { value: "BE", label: "Belgium" },
  { value: "SE", label: "Sweden" }, { value: "NO", label: "Norway" },
  { value: "DK", label: "Denmark" }, { value: "FI", label: "Finland" },
  { value: "IE", label: "Ireland" }, { value: "CH", label: "Switzerland" },
  { value: "AT", label: "Austria" }, { value: "PT", label: "Portugal" },
  { value: "PL", label: "Poland" }, { value: "GR", label: "Greece" },
  { value: "TR", label: "Turkey" }, { value: "ZA", label: "South Africa" },
  { value: "KE", label: "Kenya" }, { value: "GH", label: "Ghana" },
  { value: "EG", label: "Egypt" }, { value: "AE", label: "United Arab Emirates" },
  { value: "SA", label: "Saudi Arabia" }, { value: "IL", label: "Israel" },
  { value: "JP", label: "Japan" }, { value: "KR", label: "South Korea" },
  { value: "SG", label: "Singapore" }, { value: "HK", label: "Hong Kong" },
  { value: "TW", label: "Taiwan" }, { value: "MY", label: "Malaysia" },
  { value: "TH", label: "Thailand" }, { value: "VN", label: "Vietnam" },
  { value: "PH", label: "Philippines" }, { value: "ID", label: "Indonesia" },
  { value: "NZ", label: "New Zealand" }, { value: "BR", label: "Brazil" },
  { value: "MX", label: "Mexico" }, { value: "AR", label: "Argentina" },
  { value: "CL", label: "Chile" }, { value: "CO", label: "Colombia" },
  { value: "PE", label: "Peru" }, { value: "OTHER", label: "Other (not listed)" },
] as const;

// COMPLIANCE: Phone country code list; can be expanded.
const PHONE_CODES = [
  { value: "+1", label: "+1 US/CA" }, { value: "+44", label: "+44 UK" },
  { value: "+234", label: "+234 NG" }, { value: "+61", label: "+61 AU" },
  { value: "+91", label: "+91 IN" }, { value: "+49", label: "+49 DE" },
  { value: "+33", label: "+33 FR" }, { value: "+34", label: "+34 ES" },
  { value: "+39", label: "+39 IT" }, { value: "+31", label: "+31 NL" },
  { value: "+27", label: "+27 ZA" }, { value: "+254", label: "+254 KE" },
  { value: "+971", label: "+971 AE" }, { value: "+81", label: "+81 JP" },
  { value: "+82", label: "+82 KR" }, { value: "+65", label: "+65 SG" },
  { value: "+852", label: "+852 HK" }, { value: "+55", label: "+55 BR" },
  { value: "+52", label: "+52 MX" }, { value: "OTHER", label: "Other" },
] as const;

interface Step1Props {
  profile: KycProfile;
  onChange: (patch: Partial<KycProfile> & { taxId?: string }) => void;
}

export function Step1Personal({ profile, onChange }: Step1Props) {
  return (
    <StepCard
      title="Personal information"
      description="Enter your legal name and details as they appear on your government-issued ID."
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <TextField
          label="Legal first name"
          required
          value={profile.legalFirstName}
          onChange={(v) => onChange({ legalFirstName: v })}
          placeholder="As shown on ID"
        />
        <TextField
          label="Legal last name"
          required
          value={profile.legalLastName}
          onChange={(v) => onChange({ legalLastName: v })}
          placeholder="As shown on ID"
        />
      </div>
      <TextField
        label="Middle name"
        value={profile.legalMiddleName}
        onChange={(v) => onChange({ legalMiddleName: v })}
        placeholder="Optional"
      />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <TextField
          label="Date of birth"
          required
          type="date"
          value={profile.dateOfBirth}
          onChange={(v) => onChange({ dateOfBirth: v })}
        />
        <SelectField
          label="Nationality"
          required
          value={profile.nationality}
          onChange={(v) => onChange({ nationality: v })}
          options={COUNTRIES}
          placeholder="Select country"
        />
        <SelectField
          label="Country of residence"
          required
          value={profile.countryOfResidence}
          onChange={(v) => onChange({ countryOfResidence: v })}
          options={COUNTRIES}
          placeholder="Select country"
        />
      </div>

      <div className="pt-2 border-t border-border/40">
        <div className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-3">Residential address</div>
        <div className="space-y-4">
          <TextField
            label="Address line 1"
            required
            value={profile.addressLine1}
            onChange={(v) => onChange({ addressLine1: v })}
            placeholder="Street address"
            autoComplete="address-line1"
          />
          <TextField
            label="Address line 2"
            value={profile.addressLine2}
            onChange={(v) => onChange({ addressLine2: v })}
            placeholder="Apartment, unit, suite (optional)"
            autoComplete="address-line2"
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <TextField
              label="City"
              required
              value={profile.addressCity}
              onChange={(v) => onChange({ addressCity: v })}
              autoComplete="address-level2"
            />
            <TextField
              label="State/Region"
              value={profile.addressStateRegion}
              onChange={(v) => onChange({ addressStateRegion: v })}
              autoComplete="address-level1"
            />
            <TextField
              label="Postcode/ZIP"
              required
              value={profile.addressPostcode}
              onChange={(v) => onChange({ addressPostcode: v })}
              autoComplete="postal-code"
            />
          </div>
          <SelectField
            label="Address country"
            required
            value={profile.addressCountry}
            onChange={(v) => onChange({ addressCountry: v })}
            options={COUNTRIES}
            placeholder="Select country"
          />
        </div>
      </div>

      <div className="pt-2 border-t border-border/40">
        <div className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-3">Contact</div>
        <div className="grid grid-cols-[140px,1fr] gap-3">
          <SelectField
            label="Code"
            required
            value={profile.phoneCountryCode}
            onChange={(v) => onChange({ phoneCountryCode: v })}
            options={PHONE_CODES}
          />
          <TextField
            label="Phone number"
            required
            value={profile.phoneNumber}
            onChange={(v) => onChange({ phoneNumber: v })}
            inputMode="tel"
            autoComplete="tel"
            placeholder="1234567890"
          />
        </div>
      </div>
    </StepCard>
  );
}

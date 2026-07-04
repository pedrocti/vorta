import { useMemo } from "react";
import { CheckCircle2, AlertCircle } from "lucide-react";
import { StepCard } from "../form";
import { useGetKycDocuments } from "@workspace/api-client-react";
import type { KycDocument, KycProfile } from "@workspace/api-client-react";
import { cn } from "@/lib/utils";

type DocumentType = "ID_FRONT" | "ID_BACK" | "PROOF_OF_ADDRESS" | "SELFIE";
const REQUIRED_DOCS: DocumentType[] = ["ID_FRONT", "ID_BACK", "PROOF_OF_ADDRESS", "SELFIE"];

const DOC_LABEL: Record<DocumentType, string> = {
  ID_FRONT: "ID (front)",
  ID_BACK: "ID (back)",
  PROOF_OF_ADDRESS: "Proof of address",
  SELFIE: "Selfie",
};

interface Step6Props {
  profile: KycProfile;
}

function Row({ label, value }: { label: string; value: string | null | undefined }) {
  const missing = !value;
  return (
    <div className="flex items-start gap-3 py-2 border-b border-border/30 last:border-0">
      <div className="text-xs uppercase tracking-[0.1em] text-muted-foreground w-40 shrink-0 pt-0.5">{label}</div>
      <div className={cn("text-sm flex-1 min-w-0 break-words", missing ? "text-danger italic" : "text-foreground")}>
        {value ?? "Not provided"}
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-border/50 bg-secondary/10 p-4">
      <div className="text-xs uppercase tracking-[0.1em] text-primary/80 mb-2 font-semibold">{title}</div>
      <div className="divide-y divide-border/30">{children}</div>
    </div>
  );
}

const EMP_LABEL: Record<string, string> = {
  EMPLOYED: "Employed", SELF_EMPLOYED: "Self-employed", STUDENT: "Student",
  RETIRED: "Retired", UNEMPLOYED: "Unemployed", OTHER: "Other",
};
const SOF_LABEL: Record<string, string> = {
  SALARY: "Salary", BUSINESS_INCOME: "Business income", INVESTMENTS: "Investments",
  INHERITANCE: "Inheritance", GIFT: "Gift", SAVINGS: "Savings", OTHER: "Other",
};
const VOL_LABEL: Record<string, string> = {
  UNDER_1K: "Under $1,000", "1K_TO_10K": "$1,000 – $10,000", "10K_TO_50K": "$10,000 – $50,000",
  "50K_TO_250K": "$50,000 – $250,000", OVER_250K: "Over $250,000",
};
const PURP_LABEL: Record<string, string> = {
  PERSONAL_INVESTMENT: "Personal investment", TRADING: "Trading", SAVINGS: "Long-term savings",
  REMITTANCES: "Remittances", BUSINESS: "Business", OTHER: "Other",
};

export function Step6Review({ profile }: Step6Props) {
  const { data: docs } = useGetKycDocuments();

  const byType = useMemo(() => {
    const map = new Map<DocumentType, KycDocument>();
    if (docs) {
      for (const doc of docs) {
        map.set(doc.documentType as DocumentType, doc);
      }
    }
    return map;
  }, [docs]);

  const fullName = [profile.legalFirstName, profile.legalMiddleName, profile.legalLastName].filter(Boolean).join(" ");
  const fullAddress = [
    profile.addressLine1, profile.addressLine2, profile.addressCity,
    profile.addressStateRegion, profile.addressPostcode, profile.addressCountry,
  ].filter(Boolean).join(", ");
  const phone = profile.phoneCountryCode && profile.phoneNumber
    ? `${profile.phoneCountryCode} ${profile.phoneNumber}` : null;

  return (
    <StepCard
      title="Review & submit"
      description="Please review your information carefully before submitting. You will not be able to edit after submission."
    >
      <div className="space-y-4">
        <Section title="Personal">
          <Row label="Legal name" value={fullName || null} />
          <Row label="Date of birth" value={profile.dateOfBirth} />
          <Row label="Nationality" value={profile.nationality} />
          <Row label="Country of residence" value={profile.countryOfResidence} />
          <Row label="Address" value={fullAddress || null} />
          <Row label="Phone" value={phone} />
        </Section>

        <Section title="Employment & finances">
          <Row label="Occupation" value={profile.occupation} />
          <Row label="Employment status" value={profile.employmentStatus ? EMP_LABEL[profile.employmentStatus] : null} />
          {profile.employerName && <Row label="Employer" value={profile.employerName} />}
          <Row label="Source of funds" value={profile.sourceOfFunds ? (SOF_LABEL[profile.sourceOfFunds] + (profile.sourceOfFundsOther ? ` — ${profile.sourceOfFundsOther}` : "")) : null} />
          <Row label="Monthly volume" value={profile.monthlyVolumeBand ? VOL_LABEL[profile.monthlyVolumeBand] : null} />
          <Row label="Account purpose" value={profile.accountPurpose ? (PURP_LABEL[profile.accountPurpose] + (profile.accountPurposeOther ? ` — ${profile.accountPurposeOther}` : "")) : null} />
        </Section>

        <Section title="Tax residency">
          <Row label="Primary residency" value={profile.primaryTaxResidency} />
          <Row label="Tax ID" value={profile.taxIdMasked} />
        </Section>

        <Section title="Declarations">
          <Row label="PEP" value={profile.isPep === true ? `Yes — ${profile.pepDetails ?? ""}` : profile.isPep === false ? "No" : null} />
          <Row label="Sanctioned" value={profile.isSanctioned === true ? `Yes — ${profile.sanctionedDetails ?? ""}` : profile.isSanctioned === false ? "No" : null} />
          <Row label="Beneficial owner" value={profile.isBeneficialOwner === true ? "Yes" : profile.isBeneficialOwner === false ? "No" : null} />
        </Section>

        <Section title="Consents">
          <Row label="Terms of Service" value={profile.consentTermsAt ? "Agreed" : null} />
          <Row label="Privacy Policy" value={profile.consentPrivacyAt ? "Agreed" : null} />
          <Row label="KYC data processing" value={profile.consentKycProcessingAt ? "Agreed" : null} />
          <Row label="Periodic re-screening" value={profile.consentRescreeningAt ? "Agreed" : null} />
          <Row label="Truth attestation" value={profile.truthAttestationAt ? "Signed under penalty of perjury" : null} />
        </Section>

        <Section title="Documents">
          {REQUIRED_DOCS.map((type) => {
            const doc = byType.get(type);
            return (
              <div key={type} className="flex items-center gap-3 py-2 border-b border-border/30 last:border-0">
                {doc
                  ? <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
                  : <AlertCircle className="w-4 h-4 text-danger shrink-0" />
                }
                <div className="flex-1 min-w-0">
                  <div className="text-sm">{DOC_LABEL[type]}</div>
                  {doc
                    ? <div className="text-[11px] text-muted-foreground truncate">{doc.originalFilename}</div>
                    : <div className="text-[11px] text-danger">Missing — go back to upload</div>
                  }
                </div>
              </div>
            );
          })}
        </Section>
      </div>

      <div className="rounded-lg border border-warning/30 bg-warning/5 p-3 text-xs text-foreground/85 leading-relaxed">
        <span className="font-medium text-foreground">Before you submit:</span>{" "}
        Once submitted, you cannot edit your KYC data unless the review is rejected. Review is typically completed within 1-3 business days. You will be notified by email.
      </div>
    </StepCard>
  );
}

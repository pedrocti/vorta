import { useState, useEffect, useMemo } from "react";
import { ChevronLeft, ChevronRight, Loader2, Check, CircleDashed } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetMyKycProfile,
  useUpdateMyKycProfile,
  useSubmitMyKycProfile,
  useGetKycDocuments,
  getGetMyKycProfileQueryKey,
} from "@workspace/api-client-react";
import type { KycProfile } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Step1Personal } from "./steps/Step1Personal";
import { Step2Employment } from "./steps/Step2Employment";
import { Step3TaxResidency } from "./steps/Step3TaxResidency";
import { Step4Declarations } from "./steps/Step4Declarations";
import { Step5Documents } from "./steps/Step5Documents";
import { Step6Review } from "./steps/Step6Review";

const STEPS = [
  { key: "personal", label: "Personal", short: "1" },
  { key: "employment", label: "Employment", short: "2" },
  { key: "tax", label: "Tax", short: "3" },
  { key: "declarations", label: "Declarations", short: "4" },
  { key: "documents", label: "Documents", short: "5" },
  { key: "review", label: "Review", short: "6" },
] as const;

type StepKey = (typeof STEPS)[number]["key"];

interface KycWizardProps {
  profile: KycProfile;
}

export function KycWizard({ profile: initialProfile }: KycWizardProps) {
  const queryClient = useQueryClient();
  const updateMut = useUpdateMyKycProfile();
  const submitMut = useSubmitMyKycProfile();
  const { data: docs } = useGetKycDocuments();

  const [stepIndex, setStepIndex] = useState(0);
  // Local buffer for changes — flushed on Next/Back or explicit Save
  const [localPatch, setLocalPatch] = useState<Partial<KycProfile> & { taxId?: string }>({});
  const [taxIdDraft, setTaxIdDraft] = useState("");

  // Merge the server profile with any unsaved local changes to render fields
  const displayProfile: KycProfile = useMemo(() => ({
    ...initialProfile,
    ...localPatch,
  }), [initialProfile, localPatch]);

  const currentStep = STEPS[stepIndex];

  const handleChange = (patch: Partial<KycProfile> & { taxId?: string }) => {
    setLocalPatch((prev) => ({ ...prev, ...patch }));
  };

  const flushPatch = async () => {
    if (Object.keys(localPatch).length === 0 && !taxIdDraft) return true;
    const payload: Partial<KycProfile> & { taxId?: string } = { ...localPatch };
    if (taxIdDraft.trim().length > 0) {
      payload.taxId = taxIdDraft.trim();
    }
    try {
      await updateMut.mutateAsync({ data: payload as never });
      setLocalPatch({});
      setTaxIdDraft("");
      queryClient.invalidateQueries({ queryKey: getGetMyKycProfileQueryKey() });
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to save changes";
      toast.error(msg);
      return false;
    }
  };

  const goNext = async () => {
    const ok = await flushPatch();
    if (ok && stepIndex < STEPS.length - 1) {
      setStepIndex(stepIndex + 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const goBack = async () => {
    if (stepIndex > 0) {
      const ok = await flushPatch();
      if (ok) {
        setStepIndex(stepIndex - 1);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    }
  };

  const jumpTo = async (idx: number) => {
    if (idx === stepIndex) return;
    const ok = await flushPatch();
    if (ok) {
      setStepIndex(idx);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  // Everything the server needs before it accepts a submission, with the step
  // where each item is filled in, so the review step can say exactly what's left.
  const missing = missingItems(displayProfile, docs);
  const canSubmit = () => missing.length === 0;

  const doSubmit = async () => {
    const ok = await flushPatch();
    if (!ok) return;
    try {
      await submitMut.mutateAsync();
      toast.success("Your KYC has been submitted for review");
      queryClient.invalidateQueries({ queryKey: getGetMyKycProfileQueryKey() });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Submission failed";
      toast.error(msg);
    }
  };

  return (
    <div className="space-y-6">
      {/* Step indicator */}
      <div className="rounded-2xl bg-card/50 backdrop-blur-sm border border-border/50 p-3 sm:p-4">
        <div className="grid grid-cols-6 gap-1 sm:gap-2">
          {STEPS.map((s, idx) => {
            const done = idx < stepIndex;
            const current = idx === stepIndex;
            return (
              <button
                key={s.key}
                onClick={() => jumpTo(idx)}
                className={cn(
                  "flex flex-col items-center gap-1 py-2 rounded-lg text-[11px] transition-all",
                  current
                    ? "bg-primary/10 text-primary"
                    : done
                      ? "text-foreground hover:bg-secondary/20"
                      : "text-muted-foreground hover:bg-secondary/20",
                )}
              >
                <div className={cn(
                  "w-6 h-6 rounded-full border flex items-center justify-center text-[10px] font-semibold",
                  current
                    ? "bg-primary text-primary-foreground border-primary"
                    : done
                      ? "bg-success/20 text-success border-success/40"
                      : "border-border/60 text-muted-foreground",
                )}>
                  {done ? <Check className="w-3 h-3" /> : s.short}
                </div>
                <span className="hidden sm:block truncate max-w-full">{s.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step content */}
      {currentStep.key === "personal" && <Step1Personal profile={displayProfile} onChange={handleChange} />}
      {currentStep.key === "employment" && <Step2Employment profile={displayProfile} onChange={handleChange} />}
      {currentStep.key === "tax" && (
        <Step3TaxResidency
          profile={displayProfile}
          onChange={handleChange}
          taxIdDraft={taxIdDraft}
          setTaxIdDraft={setTaxIdDraft}
        />
      )}
      {currentStep.key === "declarations" && <Step4Declarations profile={displayProfile} onChange={handleChange} />}
      {currentStep.key === "documents" && <Step5Documents />}
      {currentStep.key === "review" && <Step6Review profile={displayProfile} />}

      {/* Navigation */}
      <div className="flex justify-between items-center gap-3">
        <Button variant="outline" onClick={goBack} disabled={stepIndex === 0 || updateMut.isPending}>
          <ChevronLeft className="w-4 h-4 mr-1" /> Back
        </Button>

        {stepIndex < STEPS.length - 1 ? (
          <Button onClick={goNext} disabled={updateMut.isPending}>
            {updateMut.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : null}
            Next <ChevronRight className="w-4 h-4 ml-1" />
          </Button>
        ) : (
          <Button onClick={doSubmit} disabled={!canSubmit() || submitMut.isPending} className="min-w-[160px]">
            {submitMut.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : null}
            Submit for review
          </Button>
        )}
      </div>

      {!canSubmit() && stepIndex === STEPS.length - 1 && (
        <div className="rounded-2xl border border-warning/30 bg-warning/5 p-4" role="alert">
          <div className="flex items-center gap-2 text-sm font-medium text-foreground">
            <CircleDashed className="w-4 h-4 text-warning" />
            {missing.length === 1 ? "1 thing left before you can submit" : `${missing.length} things left before you can submit`}
          </div>
          <ul className="mt-3 space-y-1.5">
            {missing.map((m) => (
              <li key={m.label} className="flex items-center justify-between gap-3 text-[13px]">
                <span className="text-muted-foreground">{m.label}</span>
                <button type="button" onClick={() => jumpTo(m.step)}
                  className="shrink-0 text-primary font-medium hover:underline">
                  Fix in {STEPS[m.step].label}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

type Missing = { label: string; step: number };

// Mirrors the server's submit checks (routes/kyc.ts → POST /profile/submit).
export function missingItems(p: KycProfile, docs: { documentType: string }[] | undefined): Missing[] {
  const out: Missing[] = [];
  const need = (ok: unknown, label: string, step: number) => { if (!ok) out.push({ label, step }); };
  need(p.legalFirstName, "Legal first name", 0);
  need(p.legalLastName, "Legal last name", 0);
  need(p.dateOfBirth, "Date of birth", 0);
  need(p.nationality, "Nationality", 0);
  need(p.countryOfResidence, "Country of residence", 0);
  need(p.addressLine1, "Address line 1", 0);
  need(p.addressCity, "City", 0);
  need(p.addressCountry, "Address country", 0);
  need(p.phoneCountryCode, "Phone country code", 0);
  need(p.phoneNumber, "Phone number", 0);
  need(p.occupation, "Occupation", 1);
  need(p.employmentStatus, "Employment status", 1);
  need(p.sourceOfFunds, "Source of funds", 1);
  need(p.monthlyVolumeBand, "Monthly transaction volume", 1);
  need(p.accountPurpose, "Purpose of account", 1);
  need(p.primaryTaxResidency, "Primary tax residency", 2);
  need(p.taxIdLast4, "Tax ID number", 2);
  need(p.isPep !== null && p.isPep !== undefined, "PEP question", 3);
  need(p.isSanctioned !== null && p.isSanctioned !== undefined, "Sanctions question", 3);
  need(p.isBeneficialOwner !== null && p.isBeneficialOwner !== undefined, "Beneficial owner question", 3);
  need(p.consentTermsAt, "Agree to the Terms", 3);
  need(p.consentPrivacyAt, "Agree to the Privacy Policy", 3);
  need(p.consentKycProcessingAt, "Consent to identity checks", 3);
  need(p.truthAttestationAt, "Confirm the information is true", 3);
  const have = new Set((docs ?? []).map((d) => d.documentType));
  const DOCS: [string, string][] = [["ID_FRONT", "ID (front)"], ["ID_BACK", "ID (back)"], ["PROOF_OF_ADDRESS", "Proof of address"], ["SELFIE", "Selfie"]];
  for (const [t, label] of DOCS) need(have.has(t), label, 4);
  return out;
}

// Loading skeleton for when the profile is being fetched
export function KycWizardSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-16 rounded-2xl" />
      <Skeleton className="h-96 rounded-2xl" />
      <div className="flex justify-between">
        <Skeleton className="h-9 w-24 rounded-lg" />
        <Skeleton className="h-9 w-24 rounded-lg" />
      </div>
    </div>
  );
}

import { useState, useEffect } from "react";
import { useLocation, useRoute } from "wouter";
import { format } from "date-fns";
import {
  ArrowLeft, ShieldCheck, ShieldAlert, Clock, Check, X,
  Eye, EyeOff, Loader2, User, Mail, Phone, MapPin, Calendar,
  Briefcase, DollarSign, FileText, Info, AlertTriangle, Copy,
} from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  useAdminGetKycProfileDetail,
  useAdminReviewKycProfile,
  useAdminRevealTaxId,
  getAdminGetKycProfileDetailQueryKey,
  getAdminListKycProfileQueueQueryKey,
} from "@workspace/api-client-react";
import type { KycDocument } from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { fetchKycFileAsBlobUrl } from "@/lib/kyc-upload-client";
import { cn } from "@/lib/utils";

const EMP_LABEL: Record<string, string> = {
  EMPLOYED: "Employed", SELF_EMPLOYED: "Self-employed", STUDENT: "Student",
  RETIRED: "Retired", UNEMPLOYED: "Unemployed", OTHER: "Other",
};
const SOF_LABEL: Record<string, string> = {
  SALARY: "Salary", BUSINESS_INCOME: "Business income", INVESTMENTS: "Investments",
  INHERITANCE: "Inheritance", GIFT: "Gift", SAVINGS: "Savings", OTHER: "Other",
};
const VOL_LABEL: Record<string, string> = {
  UNDER_1K: "Under $1K", "1K_TO_10K": "$1K–$10K", "10K_TO_50K": "$10K–$50K",
  "50K_TO_250K": "$50K–$250K", OVER_250K: "Over $250K",
};
const PURP_LABEL: Record<string, string> = {
  PERSONAL_INVESTMENT: "Personal investment", TRADING: "Trading", SAVINGS: "Long-term savings",
  REMITTANCES: "Remittances", BUSINESS: "Business", OTHER: "Other",
};

const DOC_LABEL: Record<string, string> = {
  ID_FRONT: "ID (front)",
  ID_BACK: "ID (back)",
  PROOF_OF_ADDRESS: "Proof of address",
  SELFIE: "Selfie",
};

export default function AdminKycDetail() {
  const [, params] = useRoute<{ userId: string }>("/admin/kyc/:userId");
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();

  const userId = params?.userId ?? "";
  const { data, isLoading } = useAdminGetKycProfileDetail(userId, {
    query: { enabled: !!userId, queryKey: getAdminGetKycProfileDetailQueryKey(userId) },
  });

  const reviewMut = useAdminReviewKycProfile();
  const [reviewMode, setReviewMode] = useState<"approve" | "reject" | null>(null);
  const [reviewNotes, setReviewNotes] = useState("");
  const [previewDoc, setPreviewDoc] = useState<KycDocument | null>(null);
  const [revealOpen, setRevealOpen] = useState(false);
  const [revealed, setRevealed] = useState<{ plaintext: string; expiresAt: string } | null>(null);
  const [revealReason, setRevealReason] = useState("");
  const revealMut = useAdminRevealTaxId();

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: getAdminGetKycProfileDetailQueryKey(userId) });
    queryClient.invalidateQueries({ queryKey: getAdminListKycProfileQueueQueryKey() });
  };

  const handleReview = () => {
    if (!reviewMode) return;
    const decision = reviewMode === "approve" ? "APPROVED" : "REJECTED";
    if (decision === "REJECTED" && !reviewNotes.trim()) {
      toast.error("Rejection notes required");
      return;
    }
    reviewMut.mutate({
      userId,
      data: { decision, notes: reviewNotes.trim() || null },
    }, {
      onSuccess: () => {
        toast.success(`Submission ${decision.toLowerCase()}`);
        setReviewMode(null);
        setReviewNotes("");
        refreshAll();
      },
      onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Review failed"),
    });
  };

  const handleReveal = () => {
    if (revealReason.trim().length < 8) {
      toast.error("A reason of at least 8 characters is required");
      return;
    }
    revealMut.mutate({
      userId,
      data: { reason: revealReason.trim() },
    }, {
      onSuccess: (data) => {
        setRevealed({ plaintext: data.plaintext, expiresAt: data.expiresAt });
        // Auto-hide after 30s
        setTimeout(() => setRevealed(null), 30 * 1000);
      },
      onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Reveal failed"),
    });
  };

  const closeReveal = () => {
    setRevealOpen(false);
    setRevealReason("");
    setRevealed(null);
  };

  const copyRevealed = () => {
    if (revealed) {
      navigator.clipboard.writeText(revealed.plaintext);
      toast.success("Copied");
    }
  };

  if (isLoading || !data) {
    return (
      <div className="space-y-6 page-enter">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => setLocation("/admin/kyc")}>
            <ArrowLeft className="w-4 h-4 mr-1" /> Queue
          </Button>
        </div>
        <Skeleton className="h-40 rounded-2xl" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Skeleton className="h-96 rounded-2xl" />
          <Skeleton className="h-96 rounded-2xl" />
        </div>
      </div>
    );
  }

  const { profile, user, documents } = data;
  const canReview = profile.status === "SUBMITTED";
  const fullLegalName = [profile.legalFirstName, profile.legalMiddleName, profile.legalLastName].filter(Boolean).join(" ");
  const fullAddress = [
    profile.addressLine1, profile.addressLine2, profile.addressCity,
    profile.addressStateRegion, profile.addressPostcode, profile.addressCountry,
  ].filter(Boolean).join(", ");
  const phone = profile.phoneCountryCode && profile.phoneNumber
    ? `${profile.phoneCountryCode} ${profile.phoneNumber}` : null;

  const statusConfig = {
    DRAFT:     { label: "In progress",  cls: "bg-secondary/40 text-muted-foreground border-border/50" },
    SUBMITTED: { label: "Pending",      cls: "bg-warning/10 text-warning border-warning/30" },
    APPROVED:  { label: "Approved",     cls: "bg-success/10 text-success border-success/30" },
    REJECTED:  { label: "Rejected",     cls: "bg-danger/10 text-danger border-danger/30" },
  }[profile.status];

  return (
    <div className="space-y-6 page-enter">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" onClick={() => setLocation("/admin/kyc")}>
          <ArrowLeft className="w-4 h-4 mr-1" /> Queue
        </Button>
      </div>

      <PageHeader
        title={fullLegalName || user.firstName + " " + user.lastName || user.email}
        description={`KYC submission for ${user.email}`}
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <span className={cn(
              "inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.1em] px-2 py-0.5 rounded-full border font-medium",
              statusConfig.cls,
            )}>
              {statusConfig.label}
            </span>
            {canReview && (
              <>
                <Button size="sm" variant="outline" onClick={() => { setReviewMode("reject"); setReviewNotes(""); }}
                  className="text-danger border-danger/50 hover:bg-danger/10 hover:text-danger">
                  <X className="w-3.5 h-3.5 mr-1.5" /> Reject
                </Button>
                <Button size="sm" onClick={() => { setReviewMode("approve"); setReviewNotes(""); }}>
                  <Check className="w-3.5 h-3.5 mr-1.5" /> Approve
                </Button>
              </>
            )}
          </div>
        }
      />

      <CrossCheckPanel profile={profile} documents={documents} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left column: profile info */}
        <div className="space-y-6">
          <Section title="Personal" icon={User}>
            <Row label="Legal name" value={fullLegalName || null} />
            <Row label="Date of birth" value={profile.dateOfBirth} />
            <Row label="Nationality" value={profile.nationality} />
            <Row label="Country of residence" value={profile.countryOfResidence} />
            <Row label="Address" value={fullAddress || null} />
            <Row label="Phone" value={phone} />
            <Row label="Email" value={user.email} />
          </Section>

          <Section title="Employment & finances" icon={Briefcase}>
            <Row label="Occupation" value={profile.occupation} />
            <Row label="Employment status" value={profile.employmentStatus ? EMP_LABEL[profile.employmentStatus] : null} />
            {profile.employerName && <Row label="Employer" value={profile.employerName} />}
            <Row label="Source of funds" value={profile.sourceOfFunds ? (SOF_LABEL[profile.sourceOfFunds] + (profile.sourceOfFundsOther ? ` — ${profile.sourceOfFundsOther}` : "")) : null} />
            <Row label="Monthly volume" value={profile.monthlyVolumeBand ? VOL_LABEL[profile.monthlyVolumeBand] : null} />
            <Row label="Account purpose" value={profile.accountPurpose ? (PURP_LABEL[profile.accountPurpose] + (profile.accountPurposeOther ? ` — ${profile.accountPurposeOther}` : "")) : null} />
          </Section>

          <Section title="Tax residency" icon={DollarSign}>
            <Row label="Primary residency" value={profile.primaryTaxResidency} />
            <div className="flex items-start gap-3 py-2 border-b border-border/30 last:border-0">
              <div className="text-xs uppercase tracking-[0.1em] text-muted-foreground w-40 shrink-0 pt-0.5">Tax ID</div>
              <div className="flex-1 min-w-0 flex items-center gap-2">
                <code className="text-sm font-mono text-foreground">{profile.taxIdMasked ?? "Not provided"}</code>
                {profile.taxIdMasked && (
                  <Button variant="ghost" size="sm" className="h-6 px-2 text-[11px]"
                    onClick={() => setRevealOpen(true)}>
                    <EyeOff className="w-3 h-3 mr-1" /> Reveal
                  </Button>
                )}
              </div>
            </div>
          </Section>

          <Section title="Declarations" icon={AlertTriangle}>
            <Row label="PEP" value={profile.isPep === true ? `Yes${profile.pepDetails ? ` — ${profile.pepDetails}` : ""}` : profile.isPep === false ? "No" : null} />
            <Row label="Sanctioned" value={profile.isSanctioned === true ? `Yes${profile.sanctionedDetails ? ` — ${profile.sanctionedDetails}` : ""}` : profile.isSanctioned === false ? "No" : null} />
            <Row label="Beneficial owner" value={profile.isBeneficialOwner === true ? "Yes" : profile.isBeneficialOwner === false ? "No" : null} />
          </Section>

          <Section title="Consents" icon={Check}>
            <Row label="Terms of Service" value={profile.consentTermsAt ? `Agreed ${format(new Date(profile.consentTermsAt), "MMM d, yyyy")}` : null} />
            <Row label="Privacy Policy" value={profile.consentPrivacyAt ? `Agreed ${format(new Date(profile.consentPrivacyAt), "MMM d, yyyy")}` : null} />
            <Row label="KYC data processing" value={profile.consentKycProcessingAt ? `Agreed ${format(new Date(profile.consentKycProcessingAt), "MMM d, yyyy")}` : null} />
            <Row label="Periodic re-screening" value={profile.consentRescreeningAt ? `Agreed ${format(new Date(profile.consentRescreeningAt), "MMM d, yyyy")}` : null} />
            <Row label="Truth attestation" value={profile.truthAttestationAt ? `Signed ${format(new Date(profile.truthAttestationAt), "MMM d, yyyy")}` : null} />
          </Section>

          {profile.screeningResult && (
            <Section title="Screening" icon={ShieldCheck}>
              <Row label="Result" value={profile.screeningResult} />
              {profile.screeningNotes && <Row label="Notes" value={profile.screeningNotes} />}
              {profile.screeningPerformedAt && <Row label="Performed" value={format(new Date(profile.screeningPerformedAt), "MMM d, yyyy 'at' HH:mm")} />}
            </Section>
          )}

          {profile.status === "REJECTED" && profile.rejectionReason && (
            <div className="rounded-xl border border-danger/30 bg-danger/5 p-4">
              <div className="text-xs uppercase tracking-[0.1em] text-danger mb-1.5 font-semibold">Previous rejection</div>
              <div className="text-sm text-foreground">{profile.rejectionReason}</div>
              {profile.reviewedAt && (
                <div className="text-[11px] text-muted-foreground mt-2">
                  {format(new Date(profile.reviewedAt), "MMM d, yyyy 'at' HH:mm")}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right column: documents */}
        <div className="space-y-6">
          <Card className="bg-card/50 backdrop-blur-sm border-border/50">
            <CardContent className="p-5 space-y-3">
              <div className="flex items-center gap-2.5">
                <FileText className="w-4 h-4 text-primary" />
                <h3 className="text-base font-semibold tracking-tight">Documents ({documents.length}/4)</h3>
              </div>
              {documents.length === 0 ? (
                <div className="text-xs text-muted-foreground py-6 text-center">No documents uploaded.</div>
              ) : (
                <div className="space-y-2">
                  {documents.map((doc) => (
                    <div key={doc.id} className="rounded-lg border border-border/50 bg-secondary/10 p-3">
                      <div className="flex items-start gap-3">
                        <div className="w-9 h-9 rounded-lg bg-background/40 border border-border/40 flex items-center justify-center shrink-0">
                          <FileText className="w-4 h-4 text-muted-foreground" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap mb-0.5">
                            <div className="text-xs font-semibold">{DOC_LABEL[doc.documentType] ?? doc.documentType}</div>
                            <span className={cn(
                              "text-[10px] uppercase tracking-[0.1em] px-1.5 py-0.5 rounded-full border font-medium",
                              doc.status === "APPROVED" ? "bg-success/10 text-success border-success/30" :
                              doc.status === "REJECTED" ? "bg-danger/10 text-danger border-danger/30" :
                                                          "bg-warning/10 text-warning border-warning/30",
                            )}>{doc.status.toLowerCase()}</span>
                          </div>
                          <div className="text-[11px] text-muted-foreground truncate">{doc.originalFilename}</div>
                          <div className="text-[10px] text-muted-foreground mt-0.5">
                            {(doc.fileSize / 1024).toFixed(0)} KB · {doc.contentType} · {format(new Date(doc.createdAt), "MMM d, HH:mm")}
                          </div>
                        </div>
                        <Button variant="outline" size="sm" onClick={() => setPreviewDoc(doc)} className="shrink-0">
                          <Eye className="w-3 h-3 mr-1" /> Preview
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Review Dialog */}
      <Dialog open={reviewMode !== null} onOpenChange={(o) => !o && setReviewMode(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{reviewMode === "approve" ? "Approve submission" : "Reject submission"}</DialogTitle>
            <DialogDescription>
              {reviewMode === "approve"
                ? "The user's KYC status will be set to APPROVED. Their withdrawal tier limits will unlock."
                : "The user will be able to edit their submission and try again. Please provide a clear reason."}
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <Textarea
              placeholder={reviewMode === "approve" ? "Optional internal notes" : "Reason for rejection (required)"}
              rows={4}
              value={reviewNotes}
              onChange={(e) => setReviewNotes(e.target.value)}
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setReviewMode(null)}>Cancel</Button>
            <Button
              onClick={handleReview}
              disabled={reviewMut.isPending || (reviewMode === "reject" && !reviewNotes.trim())}
              className={reviewMode === "reject" ? "bg-danger hover:bg-danger/90 text-danger-foreground" : ""}
            >
              {reviewMut.isPending && <Loader2 className="w-4 h-4 animate-spin mr-1.5" />}
              {reviewMode === "approve" ? "Confirm approval" : "Confirm rejection"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Tax ID Reveal Dialog */}
      <Dialog open={revealOpen} onOpenChange={(o) => !o && closeReveal()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Eye className="w-4 h-4 text-danger" /> Reveal tax ID
            </DialogTitle>
            <DialogDescription>
              This action is audit-logged. Every reveal is recorded with your reason. The plaintext will be shown for 30 seconds only.
            </DialogDescription>
          </DialogHeader>
          {!revealed ? (
            <div className="py-2 space-y-3">
              <Textarea
                placeholder="Reason for revealing this tax ID (min 8 characters)"
                rows={3}
                value={revealReason}
                onChange={(e) => setRevealReason(e.target.value)}
                autoFocus
              />
              <div className="rounded-lg border border-warning/30 bg-warning/5 p-3 flex items-start gap-2 text-xs">
                <AlertTriangle className="w-3.5 h-3.5 text-warning shrink-0 mt-0.5" />
                <span>Only reveal tax IDs when necessary for review or regulatory reporting.</span>
              </div>
            </div>
          ) : (
            <div className="py-2 space-y-3">
              <div className="rounded-lg border border-danger/30 bg-danger/5 p-4">
                <div className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground mb-2">Decrypted tax ID</div>
                <div className="flex items-center gap-2">
                  <code className="font-mono text-lg text-foreground flex-1 break-all">{revealed.plaintext}</code>
                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={copyRevealed}>
                    <Copy className="w-3.5 h-3.5" />
                  </Button>
                </div>
                <div className="text-[11px] text-muted-foreground mt-3 flex items-center gap-1.5">
                  <Clock className="w-3 h-3" />
                  Auto-hides in 30 seconds. Access logged.
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={closeReveal}>Close</Button>
            {!revealed && (
              <Button
                onClick={handleReveal}
                disabled={revealMut.isPending || revealReason.trim().length < 8}
                className="bg-danger hover:bg-danger/90 text-danger-foreground"
              >
                {revealMut.isPending && <Loader2 className="w-4 h-4 animate-spin mr-1.5" />}
                Reveal
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Preview Dialog */}
      {previewDoc && <PreviewDialog doc={previewDoc} onClose={() => setPreviewDoc(null)} />}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string | null | undefined }) {
  const missing = !value;
  return (
    <div className="flex items-start gap-3 py-2 border-b border-border/30 last:border-0">
      <div className="text-xs uppercase tracking-[0.1em] text-muted-foreground w-40 shrink-0 pt-0.5">{label}</div>
      <div className={cn("text-sm flex-1 min-w-0 break-words", missing ? "text-muted-foreground/60 italic" : "text-foreground")}>
        {value ?? "Not provided"}
      </div>
    </div>
  );
}

function Section({ title, icon: Icon, children }: { title: string; icon: React.ComponentType<{ className?: string }>; children: React.ReactNode }) {
  return (
    <Card className="bg-card/50 backdrop-blur-sm border-border/50">
      <CardContent className="p-5">
        <div className="flex items-center gap-2 mb-3">
          <Icon className="w-4 h-4 text-primary" />
          <h3 className="text-sm font-semibold tracking-tight uppercase text-primary/80" style={{ letterSpacing: "0.1em" }}>{title}</h3>
        </div>
        <div className="divide-y divide-border/30">{children}</div>
      </CardContent>
    </Card>
  );
}

interface CrossCheckPanelProps {
  profile: {
    legalFirstName?: string | null;
    legalLastName?: string | null;
    dateOfBirth?: string | null;
    addressCity?: string | null;
    addressCountry?: string | null;
  };
  documents: readonly KycDocument[];
}

function CrossCheckPanel({ profile, documents }: CrossCheckPanelProps) {
  // Heuristic cross-checks. These are guidance, not automated verification —
  // the admin still has to visually inspect the documents.
  const checks: { label: string; description: string; passed: boolean | null }[] = [];

  const hasIdFront = documents.some((d) => d.documentType === "ID_FRONT");
  const hasIdBack = documents.some((d) => d.documentType === "ID_BACK");
  const hasProofOfAddress = documents.some((d) => d.documentType === "PROOF_OF_ADDRESS");
  const hasSelfie = documents.some((d) => d.documentType === "SELFIE");

  checks.push({
    label: "All 4 documents uploaded",
    description: `${[hasIdFront, hasIdBack, hasProofOfAddress, hasSelfie].filter(Boolean).length}/4 present`,
    passed: hasIdFront && hasIdBack && hasProofOfAddress && hasSelfie,
  });

  checks.push({
    label: "Legal name provided",
    description: profile.legalFirstName && profile.legalLastName
      ? `${profile.legalFirstName} ${profile.legalLastName} — must match name on ID`
      : "Missing",
    passed: !!(profile.legalFirstName && profile.legalLastName),
  });

  checks.push({
    label: "Date of birth provided",
    description: profile.dateOfBirth
      ? `${profile.dateOfBirth} — must match DOB on ID`
      : "Missing",
    passed: !!profile.dateOfBirth,
  });

  checks.push({
    label: "Address provided",
    description: profile.addressCity && profile.addressCountry
      ? `${profile.addressCity}, ${profile.addressCountry} — must match address on proof of address`
      : "Missing",
    passed: !!(profile.addressCity && profile.addressCountry),
  });

  return (
    <Card className="bg-card/50 backdrop-blur-sm border-border/50">
      <CardContent className="p-5">
        <div className="flex items-start gap-2 mb-3">
          <Info className="w-4 h-4 text-primary mt-0.5" />
          <div>
            <h3 className="text-sm font-semibold tracking-tight">Cross-check</h3>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Automated checks. Visually confirm each item against the uploaded documents before approving.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {checks.map((c) => (
            <div key={c.label} className={cn(
              "rounded-lg border p-2.5 flex items-start gap-2",
              c.passed === true  ? "border-success/30 bg-success/5" :
              c.passed === false ? "border-warning/30 bg-warning/5" :
                                    "border-border/40 bg-secondary/10",
            )}>
              {c.passed === true
                ? <Check className="w-3.5 h-3.5 text-success shrink-0 mt-0.5" />
                : <AlertTriangle className="w-3.5 h-3.5 text-warning shrink-0 mt-0.5" />}
              <div className="min-w-0">
                <div className="text-xs font-medium">{c.label}</div>
                <div className="text-[11px] text-muted-foreground mt-0.5 truncate">{c.description}</div>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function PreviewDialog({ doc, onClose }: { doc: KycDocument; onClose: () => void }) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!doc) return;
    setLoading(true);
    let cancelled = false;
    fetchKycFileAsBlobUrl(doc.id)
      .then((url) => { if (!cancelled) setBlobUrl(url); })
      .catch((err) => { if (!cancelled) setLoadError(err instanceof Error ? err.message : "Failed to load"); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => {
      cancelled = true;
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.id]);

  const isImage = doc.contentType?.startsWith("image/");
  return (
    <div className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-card border border-border/60 rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between p-4 border-b border-border/50">
          <div className="min-w-0">
            <div className="text-sm font-semibold truncate">{doc.originalFilename}</div>
            <div className="text-[11px] text-muted-foreground">{doc.contentType} · {(doc.fileSize / 1024).toFixed(0)} KB</div>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}><X className="w-4 h-4" /></Button>
        </div>
        <div className="flex-1 overflow-auto p-4 flex items-center justify-center bg-secondary/20">
          {loading && <Skeleton className="w-full h-96 rounded-lg" />}
          {loadError && <div className="text-sm text-danger">{loadError}</div>}
          {blobUrl && !loading && !loadError && (
            isImage
              ? <img src={blobUrl} alt={doc.originalFilename} className="max-w-full max-h-[70vh] rounded-lg" />
              : <iframe src={blobUrl} title={doc.originalFilename} className="w-full h-[70vh] rounded-lg bg-white" />
          )}
        </div>
      </div>
    </div>
  );
}

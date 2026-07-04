import { useLocation } from "wouter";
import {
  ShieldCheck, ShieldAlert, ArrowRight, Check, Clock,
  ArrowUpRight, FileText, Loader2,
} from "lucide-react";
import { useGetMe, useGetMyKycProfile, useGetKycDocuments } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const TIER_LIMITS = [
  { tier: 0, name: "Unverified", features: ["Deposits enabled", "Withdrawals blocked", "View-only access to markets"], cls: "border-border/50 bg-secondary/20" },
  { tier: 1, name: "Verified",   features: ["All Tier 0 features", "Higher withdrawal caps per transaction", "Full send/convert access"], cls: "border-primary/40 bg-primary/5" },
];

export function VerificationTab() {
  const [, setLocation] = useLocation();
  const { data: user, isLoading: userLoading } = useGetMe();
  const { data: profile, isLoading: profileLoading } = useGetMyKycProfile();
  const { data: docs } = useGetKycDocuments();

  if (userLoading || profileLoading || !user || !profile) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-48 rounded-2xl" />
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    );
  }

  const kycStatus = profile.status;
  const isApproved = kycStatus === "APPROVED";
  const isPending = kycStatus === "SUBMITTED";
  const isRejected = kycStatus === "REJECTED";
  const isDraft = kycStatus === "DRAFT";

  const currentTier = isApproved ? 1 : 0;

  const approvedDocs = docs?.filter((d) => d.status === "APPROVED").length ?? 0;
  const totalDocs = docs?.length ?? 0;

  return (
    <div className="space-y-6">
      {/* Status Hero */}
      <Card className={cn(
        "backdrop-blur-sm overflow-hidden",
        isApproved   ? "bg-success/5 border-success/30" :
        isPending    ? "bg-warning/5 border-warning/30" :
        isRejected   ? "bg-danger/5 border-danger/30"   :
                       "bg-card/50 border-border/50",
      )}>
        <CardContent className="p-6">
          <div className="flex items-start gap-4">
            <div className={cn(
              "w-12 h-12 rounded-xl flex items-center justify-center shrink-0",
              isApproved ? "bg-success/20" :
              isPending  ? "bg-warning/20" :
              isRejected ? "bg-danger/20"  :
                           "bg-secondary/40",
            )}>
              {isApproved ? <ShieldCheck className="w-6 h-6 text-success" /> :
               isPending  ? <Clock className="w-6 h-6 text-warning" /> :
               isRejected ? <ShieldAlert className="w-6 h-6 text-danger" /> :
                            <ShieldAlert className="w-6 h-6 text-muted-foreground" />}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-base font-semibold tracking-tight mb-0.5">
                {isApproved && "Verification approved"}
                {isPending  && "Under review"}
                {isRejected && "Verification needs updates"}
                {isDraft    && "Verification not started"}
              </div>
              <div className="text-xs text-muted-foreground leading-relaxed">
                {isApproved && (
                  <>
                    Your account is fully verified. You have full access to withdrawals and elevated limits.
                    {profile.submittedAt && ` Verified on ${new Date(profile.submittedAt).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })}.`}
                  </>
                )}
                {isPending && (
                  <>
                    Your submission is being reviewed. This typically takes 1-3 business days.
                    {profile.submittedAt && ` Submitted on ${new Date(profile.submittedAt).toLocaleDateString(undefined, { month: "long", day: "numeric" })}.`}
                  </>
                )}
                {isRejected && (
                  <>
                    {profile.rejectionReason
                      ? <span><strong>Reviewer note:</strong> {profile.rejectionReason}</span>
                      : "Please review and resubmit."}
                  </>
                )}
                {isDraft && (
                  "Complete your identity verification to unlock full account features."
                )}
              </div>
              {!isApproved && !isPending && (
                <div className="mt-3">
                  <Button
                    size="sm"
                    onClick={() => setLocation("/kyc")}
                    className={isRejected ? "bg-danger hover:bg-danger/90 text-danger-foreground" : ""}
                  >
                    {isRejected ? "Resume verification" : "Start verification"}
                    <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                  </Button>
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tier Table */}
      <Card className="bg-card/50 backdrop-blur-sm border-border/50">
        <CardContent className="p-6 space-y-4">
          <div>
            <h3 className="text-base font-semibold tracking-tight">Account tiers</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              What each verification level unlocks.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {TIER_LIMITS.map((tier) => {
              const isCurrent = tier.tier === currentTier;
              return (
                <div
                  key={tier.tier}
                  className={cn(
                    "rounded-xl border p-4 relative",
                    isCurrent ? "border-primary bg-primary/5" : tier.cls,
                  )}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <div className={cn(
                        "text-[10px] uppercase tracking-[0.1em] px-2 py-0.5 rounded-full border font-medium",
                        isCurrent
                          ? "bg-primary/10 border-primary/40 text-primary"
                          : "bg-secondary/30 border-border/40 text-muted-foreground",
                      )}>
                        Tier {tier.tier}
                      </div>
                      <div className="text-sm font-semibold">{tier.name}</div>
                    </div>
                    {isCurrent && (
                      <div className="text-[10px] uppercase tracking-[0.1em] text-primary font-semibold">Current</div>
                    )}
                  </div>
                  <ul className="space-y-1.5 mt-3">
                    {tier.features.map((f) => (
                      <li key={f} className="flex items-start gap-1.5 text-xs text-muted-foreground">
                        <Check className="w-3 h-3 text-success shrink-0 mt-0.5" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Documents summary */}
      <Card className="bg-card/50 backdrop-blur-sm border-border/50">
        <CardContent className="p-6">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div className="flex items-start gap-2.5">
              <FileText className="w-4 h-4 text-primary mt-0.5" />
              <div>
                <h3 className="text-base font-semibold tracking-tight">Verification documents</h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {totalDocs === 0 ? "No documents uploaded yet." : `${approvedDocs} of ${totalDocs} approved.`}
                </p>
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={() => setLocation("/kyc")}>
              Manage <ArrowUpRight className="w-3.5 h-3.5 ml-1" />
            </Button>
          </div>

          {totalDocs > 0 && docs && (
            <div className="space-y-2">
              {docs.map((d) => (
                <div key={d.id} className="flex items-center gap-3 py-2 px-3 rounded-lg border border-border/40 bg-secondary/20">
                  <FileText className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-medium truncate">{d.originalFilename}</div>
                    <div className="text-[10px] text-muted-foreground">{d.documentType.replace(/_/g, " ")}</div>
                  </div>
                  <span className={cn(
                    "text-[10px] uppercase tracking-[0.1em] px-2 py-0.5 rounded-full border font-medium shrink-0",
                    d.status === "APPROVED" ? "bg-success/10 text-success border-success/30" :
                    d.status === "REJECTED" ? "bg-danger/10 text-danger border-danger/30" :
                                              "bg-warning/10 text-warning border-warning/30",
                  )}>
                    {d.status.toLowerCase()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

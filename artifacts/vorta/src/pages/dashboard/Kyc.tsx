import { useLocation } from "wouter";
import { ShieldCheck, ShieldAlert, Clock, RefreshCw } from "lucide-react";
import { useGetMyKycProfile } from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { KycWizard, KycWizardSkeleton } from "@/components/kyc/KycWizard";
import { cn } from "@/lib/utils";

export default function Kyc() {
  const [, setLocation] = useLocation();
  const { data: profile, isLoading } = useGetMyKycProfile();

  if (isLoading || !profile) {
    return (
      <div className="space-y-6 page-enter">
        <PageHeader
          title="Identity Verification"
          description="Complete your KYC to unlock full account features."
        />
        <KycWizardSkeleton />
      </div>
    );
  }

  // Non-editable states: SUBMITTED or APPROVED show a status page, not the wizard.
  // REJECTED still opens the wizard so the user can fix things and resubmit.
  if (profile.status === "SUBMITTED") {
    return (
      <div className="space-y-6 page-enter">
        <PageHeader title="Identity Verification" description="Your submission is under review." />
        <StatusBanner
          variant="under_review"
          title="Under review"
          description={
            <>
              We received your submission on{" "}
              {profile.submittedAt ? new Date(profile.submittedAt).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" }) : "recently"}.
              Review typically takes 1-3 business days. You'll be notified by email once complete.
            </>
          }
        />
        <div className="text-center">
          <Button variant="outline" size="sm" onClick={() => setLocation("/dashboard")}>Back to dashboard</Button>
        </div>
      </div>
    );
  }

  if (profile.status === "APPROVED") {
    return (
      <div className="space-y-6 page-enter">
        <PageHeader title="Identity Verification" description="You're fully verified." />
        <StatusBanner
          variant="approved"
          title="Verification approved"
          description="You have full access to Vorta's features, including higher withdrawal limits."
        />
        <div className="text-center">
          <Button size="sm" onClick={() => setLocation("/dashboard")}>Go to dashboard</Button>
        </div>
      </div>
    );
  }

  // DRAFT or REJECTED — show the wizard, with a banner for rejected
  return (
    <div className="space-y-6 page-enter">
      <PageHeader
        title="Identity Verification"
        description={profile.status === "REJECTED"
          ? "Your submission needs updates. Please review the feedback and resubmit."
          : "Complete the steps below to submit your KYC."
        }
      />

      {profile.status === "REJECTED" && (
        <StatusBanner
          variant="rejected"
          title="Submission needs changes"
          description={
            <>
              {profile.rejectionReason
                ? <span><strong>Reviewer note:</strong> {profile.rejectionReason}</span>
                : "Your submission requires updates. Please review each step, make corrections, and resubmit."}
            </>
          }
        />
      )}

      <KycWizard profile={profile} />
    </div>
  );
}

function StatusBanner({
  variant, title, description,
}: {
  variant: "under_review" | "approved" | "rejected";
  title: string;
  description: React.ReactNode;
}) {
  const config = {
    under_review: { icon: Clock, cls: "border-warning/30 bg-warning/5", iconCls: "text-warning" },
    approved: { icon: ShieldCheck, cls: "border-success/30 bg-success/5", iconCls: "text-success" },
    rejected: { icon: RefreshCw, cls: "border-danger/30 bg-danger/5", iconCls: "text-danger" },
  }[variant];
  const Icon = config.icon;

  return (
    <div className={cn("flex items-start gap-3 rounded-lg border p-4", config.cls)}>
      <div className={cn("w-10 h-10 rounded-lg bg-background/40 border border-border/40 flex items-center justify-center shrink-0", config.iconCls)}>
        <Icon className="w-5 h-5" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold tracking-tight text-foreground">{title}</div>
        <div className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{description}</div>
      </div>
    </div>
  );
}

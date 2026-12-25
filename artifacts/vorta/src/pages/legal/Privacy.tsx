import { useLocation } from "wouter";
import { Shield, ArrowLeft, AlertTriangle, Lock, Database, Eye } from "lucide-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function Privacy() {
  const [, setLocation] = useLocation();

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => window.history.length > 1 ? window.history.back() : setLocation("/")}
        >
          <ArrowLeft className="w-4 h-4 mr-1.5" />
          Back
        </Button>

        <PageHeader
          title="Privacy Policy"
          description="How Vorta handles your data"
        />

        <Card className="bg-card/50 backdrop-blur-sm border-warning/30">
          <CardContent className="p-5 sm:p-6">
            <div className="flex items-start gap-3 rounded-lg border border-warning/40 bg-warning/5 p-4 mb-6">
              <AlertTriangle className="w-5 h-5 text-warning shrink-0 mt-0.5" />
              <div className="text-sm">
                <div className="font-semibold text-foreground mb-1">Under construction</div>
                <div className="text-muted-foreground leading-relaxed">
                  Our full Privacy Policy is being prepared and legally reviewed. It will be published
                  on this page before Vorta accepts real customer data at scale. The technical
                  safeguards described below are already in place.
                </div>
              </div>
            </div>

            <div className="prose prose-invert prose-sm max-w-none space-y-5">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <Lock className="w-4 h-4 text-primary" />
                  <h2 className="text-base font-semibold m-0">What we already do</h2>
                </div>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Even before our full policy is published, the following technical protections are
                  built into Vorta today:
                </p>
                <ul className="text-sm text-muted-foreground space-y-2 mt-3">
                  <li className="flex items-start gap-2">
                    <Lock className="w-3.5 h-3.5 text-success shrink-0 mt-1" />
                    <span>
                      <span className="text-foreground font-medium">Tax IDs are encrypted at rest</span> using AES-256-GCM.
                      Only the last 4 digits are stored in plaintext for display.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Lock className="w-3.5 h-3.5 text-success shrink-0 mt-1" />
                    <span>
                      <span className="text-foreground font-medium">Passwords</span> are stored as bcrypt hashes; we never see your password in plaintext.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Eye className="w-3.5 h-3.5 text-success shrink-0 mt-1" />
                    <span>
                      <span className="text-foreground font-medium">Access to your sensitive data is audit-logged.</span>{" "}
                      Every time an admin views a tax ID, the access is recorded with a reason.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Database className="w-3.5 h-3.5 text-success shrink-0 mt-1" />
                    <span>
                      <span className="text-foreground font-medium">KYC documents</span> (ID, proof of address, selfie) are stored in access-controlled storage.
                      They are only visible to you and to authorized reviewers.
                    </span>
                  </li>
                </ul>
              </div>

              <div>
                <div className="flex items-center gap-2 mb-2">
                  <Shield className="w-4 h-4 text-primary" />
                  <h2 className="text-base font-semibold m-0">What the full policy will cover</h2>
                </div>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  When published, the Privacy Policy will describe in detail:
                </p>
                <ul className="text-sm text-muted-foreground space-y-1.5 mt-2 list-disc list-inside">
                  <li>What personal data we collect and why</li>
                  <li>Legal bases for processing under GDPR and applicable US state laws (CCPA, etc.)</li>
                  <li>How long we retain your data — including regulatory retention for KYC records</li>
                  <li>Who we share data with (sanctions screening providers, banking partners, etc.)</li>
                  <li>International data transfers and safeguards</li>
                  <li>Your rights — access, correction, deletion, portability, objection</li>
                  <li>How to exercise those rights and our response timeframes</li>
                  <li>How we handle biometric data (selfies) and sensitive identifiers (tax IDs, SSNs)</li>
                  <li>Cookies, analytics, and tracking</li>
                  <li>Data breach notification procedures</li>
                  <li>How to contact our Data Protection Officer</li>
                </ul>
              </div>

              <div>
                <h2 className="text-base font-semibold mb-2">In the meantime</h2>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Vorta is currently in a development/testing phase. If you provide personal data
                  during this phase, it is being collected for the purpose of testing our KYC flow
                  and building out our systems. If you wish to have your account and associated data
                  deleted at any time, email{" "}
                  <a href="mailto:support@vortahive.com" className="text-primary hover:underline">
                    support@vortahive.com
                  </a>{" "}
                  and we will do so, subject to any retention we are legally required to maintain.
                </p>
              </div>

              <div>
                <h2 className="text-base font-semibold mb-2">Questions</h2>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  For any privacy-related questions, contact{" "}
                  <a href="mailto:support@vortahive.com" className="text-primary hover:underline">
                    support@vortahive.com
                  </a>.
                </p>
              </div>

              <div className="pt-4 mt-4 border-t border-border/40 text-xs text-muted-foreground">
                Last updated: {new Date().toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

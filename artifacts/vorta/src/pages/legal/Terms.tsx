import { useLocation } from "wouter";
import { FileText, ArrowLeft, AlertTriangle } from "lucide-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function Terms() {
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
          title="Terms of Service"
          description="Vorta terms of service"
        />

        <Card className="bg-card/50 backdrop-blur-sm border-warning/30">
          <CardContent className="p-5 sm:p-6">
            <div className="flex items-start gap-3 rounded-lg border border-warning/40 bg-warning/5 p-4 mb-6">
              <AlertTriangle className="w-5 h-5 text-warning shrink-0 mt-0.5" />
              <div className="text-sm">
                <div className="font-semibold text-foreground mb-1">Under construction</div>
                <div className="text-muted-foreground leading-relaxed">
                  Our full Terms of Service are being prepared and legally reviewed. They will be
                  published on this page before Vorta accepts real customer funds. Until then, please
                  do not rely on the absence of terms as an indication of any commitment or waiver.
                </div>
              </div>
            </div>

            <div className="prose prose-invert prose-sm max-w-none space-y-5">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <FileText className="w-4 h-4 text-primary" />
                  <h2 className="text-base font-semibold m-0">What will be here</h2>
                </div>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  When published, the Terms of Service will cover, at minimum:
                </p>
                <ul className="text-sm text-muted-foreground space-y-1.5 mt-2 list-disc list-inside">
                  <li>Eligibility, account registration, and identity verification requirements</li>
                  <li>Description of the services provided and any custody arrangements</li>
                  <li>Fees, limits, and applicable taxes</li>
                  <li>User obligations and prohibited activities</li>
                  <li>Risk disclosures (including crypto asset volatility and regulatory risk)</li>
                  <li>Suspension, termination, and account closure</li>
                  <li>Disclaimers, limitations of liability, and indemnification</li>
                  <li>Dispute resolution, governing law, and jurisdiction</li>
                  <li>How the terms may be updated and how users will be notified</li>
                </ul>
              </div>

              <div>
                <h2 className="text-base font-semibold mb-2">In the meantime</h2>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Vorta is currently in a development/testing phase. No real customer funds are being
                  accepted or held. Any use of the platform is at your own discretion for the purpose of
                  testing and feedback.
                </p>
              </div>

              <div>
                <h2 className="text-base font-semibold mb-2">Questions</h2>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Contact us at{" "}
                  <a href="mailto:support@vortahive.com" className="text-primary hover:underline">
                    support@vortahive.com
                  </a>{" "}
                  with any questions about our terms or the timeline for their publication.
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

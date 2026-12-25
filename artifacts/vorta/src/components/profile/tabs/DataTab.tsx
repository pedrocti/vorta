import { useLocation } from "wouter";
import {
  Download, Trash2, FileText, Shield, ExternalLink, Info,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export function DataTab() {
  const [, setLocation] = useLocation();

  return (
    <div className="space-y-6">
      {/* Your data control */}
      <Card className="bg-card/50 backdrop-blur-sm border-border/50">
        <CardContent className="p-6 space-y-1">
          <div className="flex items-start gap-2.5 mb-4">
            <Shield className="w-4 h-4 text-primary mt-0.5" />
            <div>
              <h3 className="text-base font-semibold tracking-tight">Your data</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Control what happens with your personal information.
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-border/40 bg-secondary/10 p-4 flex items-start gap-3">
            <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
            <div className="text-xs text-muted-foreground leading-relaxed">
              Under GDPR (EU/UK), CCPA (California), and other regulations, you have the right to
              access, correct, or delete your personal data. KYC and transaction records may be
              retained after account closure for regulatory compliance (typically 5 years).
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Download data — placeholder */}
      <PlaceholderCard
        icon={Download}
        title="Download my data"
        description="Get a complete copy of your account data, including profile, transactions, KYC submission, and audit logs. Delivered as a JSON archive."
        cta="Request export"
        note="Coming soon — will support GDPR Article 20 data portability."
      />

      {/* Access audit — placeholder */}
      <PlaceholderCard
        icon={FileText}
        title="Data access history"
        description="See every time an admin or automated process viewed your sensitive data (like tax ID), when, and why."
        cta="View history"
        note="Coming soon — audit log endpoint in development."
      />

      {/* Legal links */}
      <Card className="bg-card/50 backdrop-blur-sm border-border/50">
        <CardContent className="p-6 space-y-4">
          <div>
            <h3 className="text-base font-semibold tracking-tight">Legal documents</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Terms and privacy policy that apply to your account.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <LegalLink
              title="Terms of Service"
              description="Rights, obligations, and the rules for using Vorta"
              onClick={() => setLocation("/terms")}
            />
            <LegalLink
              title="Privacy Policy"
              description="How we collect, use, and protect your data"
              onClick={() => setLocation("/privacy")}
            />
          </div>
        </CardContent>
      </Card>

      {/* Delete account */}
      <Card className="bg-danger/5 backdrop-blur-sm border-danger/30">
        <CardContent className="p-6 space-y-4">
          <div className="flex items-start gap-2.5">
            <Trash2 className="w-4 h-4 text-danger mt-0.5" />
            <div>
              <h3 className="text-base font-semibold tracking-tight text-foreground">Delete account</h3>
              <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                Permanently close your Vorta account. You'll lose access to your balance
                (withdraw first). KYC records may be retained for regulatory compliance.
              </p>
            </div>
          </div>
          <div className="rounded-lg border border-danger/20 bg-danger/5 p-3 flex items-start gap-2.5 text-xs">
            <Info className="w-3.5 h-3.5 text-danger shrink-0 mt-0.5" />
            <div className="text-foreground/80 leading-relaxed">
              Self-service account deletion is coming soon. In the meantime, please email{" "}
              <a href="mailto:support@vortahive.com" className="text-primary hover:underline">
                support@vortahive.com
              </a>{" "}
              from your registered email address to request account deletion.
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function PlaceholderCard({
  icon: Icon, title, description, cta, note,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string; description: string; cta: string; note: string;
}) {
  return (
    <Card className="bg-card/30 backdrop-blur-sm border-border/40 border-dashed">
      <CardContent className="p-5">
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 rounded-lg bg-secondary/40 border border-border/40 flex items-center justify-center shrink-0">
            <Icon className="w-3.5 h-3.5 text-muted-foreground" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <div className="text-sm font-medium text-foreground/90">{title}</div>
              <span className="text-[10px] uppercase tracking-[0.1em] px-1.5 py-0.5 rounded bg-secondary/40 border border-border/40 text-muted-foreground">
                Soon
              </span>
            </div>
            <div className="text-xs text-muted-foreground leading-relaxed mb-2">{description}</div>
            <div className="flex items-center justify-between gap-3">
              <div className="text-[11px] text-muted-foreground/70 italic">{note}</div>
              <Button size="sm" variant="outline" disabled className="shrink-0">
                {cta}
              </Button>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function LegalLink({ title, description, onClick }: { title: string; description: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="text-left rounded-xl border border-border/50 bg-secondary/10 p-3 hover:border-border hover:bg-secondary/20 transition-all group"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-medium">{title}</div>
          <div className="text-[11px] text-muted-foreground mt-0.5">{description}</div>
        </div>
        <ExternalLink className="w-3.5 h-3.5 text-muted-foreground shrink-0 mt-0.5 group-hover:text-foreground transition-colors" />
      </div>
    </button>
  );
}

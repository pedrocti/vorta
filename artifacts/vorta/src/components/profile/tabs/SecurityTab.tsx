import { useState } from "react";
import {
  Key, ShieldCheck, ShieldAlert, Loader2, Check, X,
  Copy, Monitor, Clock, Sparkles, AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetMe, useChangePassword, useSetup2fa, useDisable2fa, useVerify2fa,
  getGetMeQueryKey,
} from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Field } from "@/components/kyc/form";
import { cn } from "@/lib/utils";

export function SecurityTab() {
  const queryClient = useQueryClient();
  const { data: user, isLoading } = useGetMe();

  if (isLoading || !user) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-40 rounded-2xl" />
        <Skeleton className="h-56 rounded-2xl" />
        <Skeleton className="h-40 rounded-2xl" />
      </div>
    );
  }

  const refresh = () => queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });

  return (
    <div className="space-y-6">
      <SecurityScoreCard twoFactorEnabled={user.twoFactorEnabled ?? false} />
      <PasswordCard />
      <TwoFactorCard enabled={user.twoFactorEnabled ?? false} onChange={refresh} />
      <ComingSoonCard
        icon={Sparkles}
        title="Backup codes"
        description="Generate 10 one-time recovery codes. Use if you lose your authenticator device."
        cta="Coming soon"
      />
      <ComingSoonCard
        icon={Monitor}
        title="Active sessions"
        description="See where you're signed in and revoke sessions remotely."
        cta="Coming soon"
      />
      <ComingSoonCard
        icon={Clock}
        title="Login history"
        description="Recent sign-in activity, including IP and device details."
        cta="Coming soon"
      />
    </div>
  );
}

// ============================================================================
// Security posture card at top — visual "score" based on what's enabled
// ============================================================================
function SecurityScoreCard({ twoFactorEnabled }: { twoFactorEnabled: boolean }) {
  // Password set = +1, 2FA on = +1. Max 2 for now; will grow with more features.
  const score = 1 + (twoFactorEnabled ? 1 : 0);
  const max = 2;
  const pct = (score / max) * 100;
  const status = score === max ? "strong" : score >= 1 ? "medium" : "weak";
  const config = {
    strong: { label: "Strong", cls: "text-success", bar: "bg-success" },
    medium: { label: "Improvable", cls: "text-warning", bar: "bg-warning" },
    weak: { label: "Weak", cls: "text-danger", bar: "bg-danger" },
  }[status];

  return (
    <Card className="bg-card/50 backdrop-blur-sm border-border/50">
      <CardContent className="p-6">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h3 className="text-base font-semibold tracking-tight">Security posture</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              A quick summary of your account protections.
            </p>
          </div>
          <div className={cn("text-sm font-semibold", config.cls)}>{config.label}</div>
        </div>
        <div className="h-2 bg-secondary/40 rounded-full overflow-hidden">
          <div className={cn("h-full transition-all", config.bar)} style={{ width: `${pct}%` }} />
        </div>
        <div className="grid grid-cols-2 gap-3 mt-4">
          <PostureRow enabled label="Password set" />
          <PostureRow enabled={twoFactorEnabled} label="Two-factor auth" />
        </div>
        {!twoFactorEnabled && (
          <div className="mt-4 rounded-lg border border-warning/30 bg-warning/5 p-3 flex items-start gap-2.5 text-xs">
            <ShieldAlert className="w-4 h-4 text-warning shrink-0 mt-0.5" />
            <div>
              <div className="font-medium text-foreground">Enable 2FA to protect your funds</div>
              <div className="text-muted-foreground mt-0.5">
                Without 2FA, someone with your password can drain your account. It takes 90 seconds to set up.
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function PostureRow({ enabled, label }: { enabled: boolean; label: string }) {
  return (
    <div className="flex items-center gap-2 text-xs">
      <div className={cn(
        "w-5 h-5 rounded-full flex items-center justify-center",
        enabled ? "bg-success/20 text-success" : "bg-secondary/40 text-muted-foreground",
      )}>
        {enabled ? <Check className="w-3 h-3" /> : <X className="w-3 h-3" />}
      </div>
      <span className={cn(enabled ? "text-foreground" : "text-muted-foreground")}>{label}</span>
    </div>
  );
}

// ============================================================================
// Password change
// ============================================================================
function PasswordCard() {
  const changeMut = useChangePassword();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");

  const canSubmit = current.length >= 1 && next.length >= 10 && next === confirm && !changeMut.isPending;

  const strength = getPasswordStrength(next);

  const handleSubmit = () => {
    if (!canSubmit) return;
    changeMut.mutate(
      { data: { currentPassword: current, newPassword: next } },
      {
        onSuccess: () => {
          toast.success("Password changed");
          setCurrent(""); setNext(""); setConfirm("");
        },
        onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Failed to change password"),
      },
    );
  };

  return (
    <Card className="bg-card/50 backdrop-blur-sm border-border/50">
      <CardContent className="p-6 space-y-5">
        <div className="flex items-center gap-2.5">
          <Key className="w-4 h-4 text-primary" />
          <div>
            <h3 className="text-base font-semibold tracking-tight">Password</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Use a unique password. Aim for 16+ characters with a passphrase.
            </p>
          </div>
        </div>

        <Field label="Current password">
          <Input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} placeholder="••••••••" />
        </Field>

        <Field label="New password" hint="At least 10 characters. Longer is better.">
          <Input type="password" value={next} onChange={(e) => setNext(e.target.value)} placeholder="••••••••" />
          {next.length > 0 && (
            <div className="mt-2 space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-muted-foreground">Strength</span>
                <span className={strength.cls}>{strength.label}</span>
              </div>
              <div className="h-1.5 bg-secondary/40 rounded-full overflow-hidden">
                <div className={cn("h-full transition-all", strength.bar)} style={{ width: `${strength.pct}%` }} />
              </div>
            </div>
          )}
        </Field>

        <Field
          label="Confirm new password"
          error={confirm.length > 0 && next !== confirm ? "Passwords don't match" : null}
        >
          <Input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="••••••••" />
        </Field>

        <div className="flex items-center justify-end">
          <Button size="sm" onClick={handleSubmit} disabled={!canSubmit}>
            {changeMut.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
            Update password
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function getPasswordStrength(password: string) {
  if (password.length === 0) return { label: "", pct: 0, cls: "text-muted-foreground", bar: "bg-secondary/40" };
  let score = 0;
  if (password.length >= 10) score++;
  if (password.length >= 16) score++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;

  if (score <= 2) return { label: "Weak", pct: 30, cls: "text-danger", bar: "bg-danger" };
  if (score <= 3) return { label: "Fair", pct: 55, cls: "text-warning", bar: "bg-warning" };
  if (score <= 4) return { label: "Good", pct: 80, cls: "text-primary", bar: "bg-primary" };
  return { label: "Strong", pct: 100, cls: "text-success", bar: "bg-success" };
}

// ============================================================================
// 2FA management (setup / disable / verify)
// ============================================================================
function TwoFactorCard({ enabled, onChange }: { enabled: boolean; onChange: () => void }) {
  const setupMut = useSetup2fa();
  const verifyMut = useVerify2fa();
  const disableMut = useDisable2fa();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [setupData, setSetupData] = useState<{ qrCode: string; secret: string; backupCodes: string[] } | null>(null);
  const [verifyCode, setVerifyCode] = useState("");
  const [confirmDisable, setConfirmDisable] = useState(false);
  const [disableCode, setDisableCode] = useState("");

  const handleSetup = () => {
    setupMut.mutate(undefined, {
      onSuccess: (data) => {
        setSetupData(data);
        setDialogOpen(true);
      },
      onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Failed to start 2FA setup"),
    });
  };

  const handleVerify = () => {
    if (verifyCode.length < 6) return;
    verifyMut.mutate({ data: { code: verifyCode } }, {
      onSuccess: () => {
        toast.success("2FA enabled");
        setDialogOpen(false);
        setSetupData(null);
        setVerifyCode("");
        onChange();
      },
      onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Invalid code"),
    });
  };

  const handleDisable = () => {
    if (disableCode.length !== 6) return;
    disableMut.mutate({ data: { code: disableCode } }, {
      onSuccess: () => {
        toast.success("2FA disabled");
        setConfirmDisable(false);
        setDisableCode("");
        onChange();
      },
      onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Failed to disable"),
    });
  };

  const handleCancelDisable = () => {
    setConfirmDisable(false);
    setDisableCode("");
  };

  const copySecret = () => {
    if (setupData) {
      navigator.clipboard.writeText(setupData.secret);
      toast.success("Secret copied");
    }
  };

  return (
    <>
      <Card className="bg-card/50 backdrop-blur-sm border-border/50">
        <CardContent className="p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-primary mt-0.5" />
              <div>
                <h3 className="text-base font-semibold tracking-tight">Two-factor authentication</h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Requires a code from your authenticator app on every sign-in.
                </p>
              </div>
            </div>
            <span className={cn(
              "text-[10px] uppercase tracking-[0.1em] px-2 py-0.5 rounded-full border font-medium shrink-0",
              enabled
                ? "bg-success/10 text-success border-success/30"
                : "bg-warning/10 text-warning border-warning/30",
            )}>
              {enabled ? "Enabled" : "Disabled"}
            </span>
          </div>

          {enabled ? (
            !confirmDisable ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setConfirmDisable(true)}
                className="text-danger border-danger/50 hover:bg-danger/10 hover:text-danger"
              >
                <ShieldAlert className="w-3.5 h-3.5 mr-1.5" /> Disable 2FA
              </Button>
            ) : (
              <div className="rounded-lg border border-danger/30 bg-danger/5 p-3 space-y-3">
                <div className="flex items-start gap-2 text-xs">
                  <AlertTriangle className="w-4 h-4 text-danger shrink-0 mt-0.5" />
                  <div>
                    <div className="font-medium text-foreground">Really disable 2FA?</div>
                    <div className="text-muted-foreground mt-0.5">
                      Your account will only be protected by your password. Enter your current 6-digit code to confirm.
                    </div>
                  </div>
                </div>
                <Input
                  className="font-mono tracking-[0.2em] text-center"
                  placeholder="000000"
                  maxLength={6}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={disableCode}
                  onChange={(e) => setDisableCode(e.target.value.replace(/\D/g, ""))}
                />
                <div className="flex gap-2 justify-end">
                  <Button size="sm" variant="ghost" onClick={handleCancelDisable} disabled={disableMut.isPending}>
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    className="bg-danger hover:bg-danger/90 text-danger-foreground"
                    onClick={handleDisable}
                    disabled={disableMut.isPending || disableCode.length !== 6}
                  >
                    {disableMut.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
                    Yes, disable
                  </Button>
                </div>
              </div>
            )
          ) : (
            <Button size="sm" onClick={handleSetup} disabled={setupMut.isPending}>
              {setupMut.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
              Set up 2FA
            </Button>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={(o) => { if (!o) { setDialogOpen(false); setSetupData(null); setVerifyCode(""); } }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Set up two-factor authentication</DialogTitle>
            <DialogDescription>
              Scan the QR code with an authenticator app (Google Authenticator, 1Password, Authy) and enter the 6-digit code.
            </DialogDescription>
          </DialogHeader>
          {setupData && (
            <div className="space-y-5 py-2">
              <div className="rounded-xl bg-white p-4 flex justify-center">
                <img src={setupData.qrCode} alt="2FA QR code" className="w-48 h-48" />
              </div>
              <div className="rounded-lg border border-border/50 bg-secondary/20 p-3">
                <div className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground mb-1">Or enter manually</div>
                <div className="flex items-center gap-2">
                  <code className="font-mono text-xs text-foreground flex-1 break-all">{setupData.secret}</code>
                  <Button variant="ghost" size="icon" className="h-6 w-6" onClick={copySecret}>
                    <Copy className="w-3 h-3" />
                  </Button>
                </div>
              </div>
              <Field label="Verification code" hint="6 digits from your authenticator app">
                <div className="flex gap-2">
                  <Input
                    className="font-mono tracking-[0.2em] text-center text-base"
                    placeholder="000000"
                    maxLength={6}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={verifyCode}
                    onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, ""))}
                  />
                  <Button onClick={handleVerify} disabled={verifyCode.length < 6 || verifyMut.isPending}>
                    {verifyMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Verify"}
                  </Button>
                </div>
              </Field>
              {setupData.backupCodes && setupData.backupCodes.length > 0 && (
                <div className="rounded-lg border border-warning/30 bg-warning/5 p-3">
                  <div className="text-xs font-medium text-foreground mb-1.5">Backup codes</div>
                  <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
                    {setupData.backupCodes.map((c) => <div key={c} className="text-muted-foreground">{c}</div>)}
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-2 leading-relaxed">
                    Save these in a safe place. Each can be used once to sign in if you lose your device.
                  </div>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

// ============================================================================
// Placeholder for features not yet built
// ============================================================================
function ComingSoonCard({
  icon: Icon, title, description, cta,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string; description: string; cta: string;
}) {
  return (
    <Card className="bg-card/30 backdrop-blur-sm border-border/40 border-dashed">
      <CardContent className="p-5">
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 rounded-lg bg-secondary/40 border border-border/40 flex items-center justify-center shrink-0">
            <Icon className="w-3.5 h-3.5 text-muted-foreground" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-0.5">
              <div className="text-sm font-medium text-foreground/90">{title}</div>
              <span className="text-[10px] uppercase tracking-[0.1em] px-1.5 py-0.5 rounded bg-secondary/40 border border-border/40 text-muted-foreground">
                {cta}
              </span>
            </div>
            <div className="text-xs text-muted-foreground leading-relaxed">{description}</div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

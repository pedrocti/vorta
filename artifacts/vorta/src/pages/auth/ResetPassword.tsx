import { useState } from "react";
import { Link } from "wouter";
import { Loader2, ArrowLeft, CheckCircle2, Check, Circle, Eye, EyeOff } from "lucide-react";
import { useResetPassword } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { VortaLogo } from "@/components/shared/VortaLogo";
import { FormError } from "@/components/auth/FormError";
import { cn } from "@/lib/utils";

// Same rules as the server (lib/auth.ts → validatePassword).
const RULES: [string, (p: string) => boolean][] = [
  ["At least 10 characters", (p) => p.length >= 10],
  ["An uppercase letter", (p) => /[A-Z]/.test(p)],
  ["A lowercase letter", (p) => /[a-z]/.test(p)],
  ["A number", (p) => /[0-9]/.test(p)],
  ["A special character", (p) => /[^A-Za-z0-9]/.test(p)],
];

// Opened from a "reset your password" email or an admin's "set your password" link:
// /reset-password?token=…
export default function ResetPassword() {
  const token = new URLSearchParams(window.location.search).get("token") ?? "";
  const resetMut = useResetPassword();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const rulesOk = RULES.every(([, ok]) => ok(password));
  const matches = password.length > 0 && password === confirm;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!rulesOk) { setError("Your password doesn't meet all the rules yet."); return; }
    if (!matches) { setError("The two passwords don't match."); return; }
    resetMut.mutate(
      { data: { token, password } },
      {
        onSuccess: () => setDone(true),
        onError: (err: unknown) => {
          const msg = err instanceof Error ? err.message : "";
          setError(/invalid|expired/i.test(msg)
            ? "This link has expired or was already used. Ask for a new one from the sign-in page (Forgot password)."
            : msg || "Couldn't save your password. Please try again.");
        },
      },
    );
  };

  return (
    <div className="min-h-[100dvh] bg-background flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-[380px] space-y-8">
        <div className="flex flex-col items-center gap-6">
          <VortaLogo size="lg" />
          <div className="text-center space-y-1.5">
            <h1 className="text-[22px] font-semibold tracking-tight text-foreground">
              {done ? "Password saved" : "Choose your password"}
            </h1>
            <p className="text-[13px] text-muted-foreground max-w-[300px]">
              {done ? "You can now sign in with your new password." : "Pick a strong password for your VortaHive account."}
            </p>
          </div>
        </div>

        <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
          <CardContent className="p-6 space-y-5">
            {!token ? (
              <FormError message="This link is missing its code. Open the link from your email again, or ask for a new one." />
            ) : done ? (
              <div className="space-y-4">
                <div className="flex items-center gap-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-3 py-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" strokeWidth={2} />
                  <p className="text-[12.5px] text-emerald-600 dark:text-emerald-400 font-medium">Your password has been saved</p>
                </div>
                <Button asChild className="w-full h-11 font-medium"><a href="/login.html">Sign in</a></Button>
              </div>
            ) : (
              <form onSubmit={submit} className="space-y-4" noValidate>
                <FormError message={error} />
                <div className="space-y-1.5">
                  <label htmlFor="rp-new" className="text-[11px] font-medium tracking-tight">New password</label>
                  <div className="relative">
                    <Input id="rp-new" type={show ? "text" : "password"} autoComplete="new-password" value={password}
                      onChange={(e) => setPassword(e.target.value)} className="bg-background/50 h-11 pr-10" />
                    <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                      {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <ul className="grid grid-cols-1 gap-1" aria-label="Password rules">
                  {RULES.map(([label, ok]) => {
                    const met = ok(password);
                    return (
                      <li key={label} className={cn("flex items-center gap-2 text-[12px]", met ? "text-emerald-500" : "text-muted-foreground")}>
                        {met ? <Check className="w-3.5 h-3.5" /> : <Circle className="w-3 h-3" />}{label}
                      </li>
                    );
                  })}
                </ul>
                <div className="space-y-1.5">
                  <label htmlFor="rp-confirm" className="text-[11px] font-medium tracking-tight">Confirm password</label>
                  <Input id="rp-confirm" type={show ? "text" : "password"} autoComplete="new-password" value={confirm}
                    onChange={(e) => setConfirm(e.target.value)} className="bg-background/50 h-11" />
                  {confirm && !matches && <p className="text-[11px] text-danger">Passwords don't match</p>}
                </div>
                <Button type="submit" className="w-full h-11 font-medium" disabled={resetMut.isPending}>
                  {resetMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save password"}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>

        <div className="flex justify-center">
          <Link href="/login" className="inline-flex items-center gap-1.5 text-[12.5px] text-muted-foreground hover:text-foreground transition-colors">
            <ArrowLeft className="w-3.5 h-3.5" strokeWidth={2} />Back to sign in
          </Link>
        </div>
      </div>
    </div>
  );
}

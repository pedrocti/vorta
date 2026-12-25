import { useState } from "react";
import { Loader2, Copy, Check, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { useAdminCreateUser, getGetAdminUsersQueryKey } from "@workspace/api-client-react";
import type { AdminCreateUserResponse } from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

const EMPTY = { firstName: "", lastName: "", email: "", username: "", openingBalance: "", source: "" };

// Admin → Users → Create account: a new user, an optional opening balance (pending or
// spendable, recorded like any admin credit) and a one-time link for them to set a password.
export function CreateAccountDialog({ open, onOpenChange, currency }: { open: boolean; onOpenChange: (v: boolean) => void; currency: string }) {
  const qc = useQueryClient();
  const createMut = useAdminCreateUser();
  const [f, setF] = useState(EMPTY);
  const [pending, setPending] = useState(true);
  const [done, setDone] = useState<AdminCreateUserResponse | null>(null);
  const [copied, setCopied] = useState(false);
  const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }));

  const balance = f.openingBalance.trim();
  const hasBalance = balance !== "" && Number(balance) > 0;
  const valid = f.firstName.trim() && f.lastName.trim() && /\S+@\S+\.\S+/.test(f.email)
    && (!balance || /^\d+(\.\d{1,8})?$/.test(balance)) && (!hasBalance || f.source.trim());

  const close = (v: boolean) => {
    onOpenChange(v);
    if (!v) { setF(EMPTY); setPending(true); setDone(null); setCopied(false); }
  };

  const submit = () => {
    createMut.mutate(
      { data: {
        firstName: f.firstName.trim(), lastName: f.lastName.trim(), email: f.email.trim(),
        username: f.username.trim() || null,
        openingBalance: hasBalance ? balance : null,
        pending, source: hasBalance ? f.source.trim() : null,
      } },
      {
        onSuccess: (res) => {
          setDone(res);
          qc.invalidateQueries({ queryKey: getGetAdminUsersQueryKey() });
          toast.success(`Account created for ${res.user.email}`);
        },
        onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Couldn't create the account"),
      },
    );
  };

  const copy = async () => {
    if (!done) return;
    try { await navigator.clipboard.writeText(done.setPasswordUrl); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    catch { toast.error("Couldn't copy; select the link and copy it by hand"); }
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        {done ? (
          <>
            <DialogHeader>
              <DialogTitle>Account created</DialogTitle>
              <DialogDescription>
                {done.user.firstName} {done.user.lastName} · {done.user.email} · @{done.user.username}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-1">
              {done.openingBalance && (
                <div className="rounded-lg border border-border/60 p-3 text-[13px]">
                  Opening balance <span className="font-mono font-semibold">{done.openingBalance.amount} {done.openingBalance.currency}</span>{" "}
                  {done.openingBalance.pending ? "held as pending: release it in Pending Credits when ready." : "added to the spendable balance."}
                </div>
              )}
              <div className="space-y-1.5">
                <Label className="text-[12px]">Set-password link <span className="text-muted-foreground font-normal">(works once, for {done.setPasswordExpiresHours} hours)</span></Label>
                <div className="flex gap-2">
                  <Input readOnly value={done.setPasswordUrl} className="font-mono text-[11px]" onFocus={(e) => e.currentTarget.select()} aria-label="Set-password link" />
                  <Button type="button" variant="outline" size="icon" onClick={copy} aria-label="Copy link">
                    {copied ? <Check className="w-4 h-4 text-success" /> : <Copy className="w-4 h-4" />}
                  </Button>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  We also email it if email is set up. Anyone with this link can take over the account, so only give it to the account holder.
                  The account starts unverified; KYC is done the normal way.
                </p>
              </div>
            </div>
            <DialogFooter>
              <Button onClick={() => close(false)}>Done</Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Create account</DialogTitle>
              <DialogDescription>
                Creates the user with an optional opening balance. The balance is recorded as an audit-logged admin credit.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-1">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label className="text-[12px]" htmlFor="ca-first">First name</Label><Input id="ca-first" value={f.firstName} onChange={set("firstName")} /></div>
                <div className="space-y-1.5"><Label className="text-[12px]" htmlFor="ca-last">Last name</Label><Input id="ca-last" value={f.lastName} onChange={set("lastName")} /></div>
              </div>
              <div className="space-y-1.5"><Label className="text-[12px]" htmlFor="ca-email">Email</Label><Input id="ca-email" type="email" value={f.email} onChange={set("email")} placeholder="name@example.com" /></div>
              <div className="space-y-1.5">
                <Label className="text-[12px]" htmlFor="ca-user">Username <span className="text-muted-foreground font-normal">(optional, made from the email if empty)</span></Label>
                <Input id="ca-user" value={f.username} onChange={set("username")} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[12px]" htmlFor="ca-bal">Opening balance <span className="text-muted-foreground font-normal">({currency}, optional)</span></Label>
                <Input id="ca-bal" inputMode="decimal" value={f.openingBalance} onChange={set("openingBalance")} placeholder="0.00" className="font-mono" />
              </div>
              {hasBalance && (
                <>
                  <div className="space-y-1.5">
                    <Label className="text-[12px]" htmlFor="ca-src">Source <span className="text-muted-foreground font-normal">(shown to the user)</span></Label>
                    <Textarea id="ca-src" value={f.source} onChange={set("source")} className="min-h-[56px]"
                      placeholder="e.g. Test account – not real funds, do not pay out" />
                    <p className="text-[11px] text-muted-foreground">Appears in the user's activity exactly as typed. Say truthfully where the money comes from.</p>
                  </div>
                  <div className="flex items-center justify-between rounded-lg border border-border/60 p-3">
                    <div>
                      <div className="text-[13px] font-medium">Hold as pending</div>
                      <div className="text-[11px] text-muted-foreground">
                        {pending ? "Shows as pending until you release it." : "Goes straight into the spendable balance."}
                      </div>
                    </div>
                    <Switch checked={pending} onCheckedChange={setPending} aria-label="Hold as pending" />
                  </div>
                </>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => close(false)}>Cancel</Button>
              <Button onClick={submit} disabled={!valid || createMut.isPending}>
                {createMut.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <UserPlus className="w-4 h-4 mr-2" />}
                Create account
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

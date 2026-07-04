import { useEffect, useState } from "react";
import { Mail, Save, Send, Loader2, CheckCircle2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import {
  useAdminGetSmtpSettings,
  useAdminUpdateSmtpSettings,
  useAdminTestSmtp,
  getAdminGetSmtpSettingsQueryKey,
} from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

interface FormState {
  host: string;
  port: number;
  secure: boolean;
  username: string;
  password: string;
  fromAddress: string;
  fromName: string;
  enabled: boolean;
}

const EMPTY: FormState = {
  host: "", port: 465, secure: true, username: "",
  password: "", fromAddress: "", fromName: "Vorta", enabled: false,
};

export default function AdminSmtpSettings() {
  const queryClient = useQueryClient();
  const { data: current, isLoading } = useAdminGetSmtpSettings();
  const updateMut = useAdminUpdateSmtpSettings();
  const testMut = useAdminTestSmtp();

  const [form, setForm] = useState<FormState>(EMPTY);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [testOpen, setTestOpen] = useState(false);
  const [testAddress, setTestAddress] = useState("");

  // Hydrate form from server state once
  useEffect(() => {
    if (current && !hasLoaded) {
      setForm({
        host: current.host || "",
        port: current.port || 465,
        secure: current.secure ?? true,
        username: current.username || "",
        password: "",
        fromAddress: current.fromAddress || "",
        fromName: current.fromName || "Vorta",
        enabled: current.enabled ?? false,
      });
      setHasLoaded(true);
    }
  }, [current, hasLoaded]);

  const refresh = () => queryClient.invalidateQueries({ queryKey: getAdminGetSmtpSettingsQueryKey() });

  const handleSave = () => {
    if (!form.host || !form.username || !form.fromAddress || !form.fromName) {
      toast.error("Host, username, from address, and from name are required");
      return;
    }
    if (form.port < 1 || form.port > 65535) {
      toast.error("Port must be 1–65535");
      return;
    }
    // Password only sent if non-empty (preserves stored value on partial updates)
    const payload = {
      host: form.host, port: form.port, secure: form.secure,
      username: form.username, fromAddress: form.fromAddress,
      fromName: form.fromName, enabled: form.enabled,
      ...(form.password ? { password: form.password } : {}),
    };
    updateMut.mutate(
      { data: payload },
      {
        onSuccess: () => {
          toast.success("SMTP settings saved");
          setForm((f) => ({ ...f, password: "" })); // clear password field
          refresh();
        },
        onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Save failed"),
      },
    );
  };

  const handleTest = () => {
    if (!testAddress) { toast.error("Enter an email to send the test to"); return; }
    testMut.mutate(
      { data: { toAddress: testAddress } },
      {
        onSuccess: (result) => {
          if (result.success) toast.success(result.message || "Test email sent");
          else toast.error(result.message || "Test failed");
          setTestOpen(false);
          refresh();
        },
        onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Test failed"),
      },
    );
  };

  if (isLoading) {
    return (
      <div className="space-y-6 page-enter">
        <PageHeader title="SMTP Settings" description="Configure outbound email delivery." />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  const isConfigured = !!current?.host;
  const lastStatus = current?.lastTestStatus;
  const lastTested = current?.lastTestedAt;

  return (
    <div className="space-y-6 page-enter max-w-2xl">
      <PageHeader
        title="SMTP Settings"
        description="Configure outbound email for deposit notifications, password resets, and admin alerts."
      />

      {isConfigured && lastTested && (
        <div className={cn(
          "flex items-start gap-3 rounded-lg border p-3 text-sm",
          lastStatus === "success"
            ? "border-success/30 bg-success/5"
            : "border-warning/30 bg-warning/5"
        )}>
          {lastStatus === "success"
            ? <CheckCircle2 className="w-4 h-4 text-success shrink-0 mt-0.5" />
            : <XCircle className="w-4 h-4 text-warning shrink-0 mt-0.5" />}
          <div className="flex-1">
            <div className="font-medium">
              {lastStatus === "success" ? "Last test succeeded" : "Last test failed"}
            </div>
            <div className="text-xs text-muted-foreground mt-0.5">
              {format(new Date(lastTested), "MMM d, yyyy 'at' HH:mm")}
              {lastStatus !== "success" && lastStatus && <> · {lastStatus}</>}
            </div>
          </div>
        </div>
      )}

      <Card className="bg-card/50 backdrop-blur-sm border-border/50">
        <CardContent className="p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">SMTP host</label>
              <Input value={form.host} onChange={(e) => setForm({...form, host: e.target.value})} placeholder="smtp.hostinger.com" className="font-mono" />
            </div>
            <div>
              <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">Port</label>
              <Input type="number" min="1" max="65535" value={form.port} onChange={(e) => setForm({...form, port: parseInt(e.target.value) || 465})} className="font-mono" />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border/60 bg-secondary/20 px-3 py-2.5">
            <div>
              <div className="text-sm font-medium">SSL/TLS (secure)</div>
              <div className="text-xs text-muted-foreground">Enable for port 465. Disable for STARTTLS on port 587.</div>
            </div>
            <Switch checked={form.secure} onCheckedChange={(v) => setForm({...form, secure: v})} />
          </div>

          <div>
            <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">Username (full email)</label>
            <Input value={form.username} onChange={(e) => setForm({...form, username: e.target.value})} placeholder="noreply@yourdomain.com" className="font-mono" />
          </div>

          <div>
            <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">
              Password {isConfigured && <span className="normal-case tracking-normal text-muted-foreground">· leave blank to keep existing</span>}
            </label>
            <Input type="password" value={form.password} onChange={(e) => setForm({...form, password: e.target.value})} placeholder={isConfigured ? "••••••••" : "SMTP password"} className="font-mono" />
            <p className="text-[11px] text-muted-foreground mt-1.5">
              Stored encrypted at rest with AES-256-GCM.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">From address</label>
              <Input value={form.fromAddress} onChange={(e) => setForm({...form, fromAddress: e.target.value})} placeholder="noreply@yourdomain.com" className="font-mono" />
            </div>
            <div>
              <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">From name</label>
              <Input value={form.fromName} onChange={(e) => setForm({...form, fromName: e.target.value})} placeholder="Vorta" />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-primary/30 bg-primary/5 px-3 py-2.5">
            <div>
              <div className="text-sm font-medium">Enable email sending</div>
              <div className="text-xs text-muted-foreground">When off, the system queues nothing — notifications are silently skipped.</div>
            </div>
            <Switch checked={form.enabled} onCheckedChange={(v) => setForm({...form, enabled: v})} />
          </div>

          <div className="flex flex-col sm:flex-row gap-2 pt-2">
            <Button onClick={handleSave} disabled={updateMut.isPending} className="flex-1">
              {updateMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Save className="w-4 h-4 mr-1.5" />Save settings</>}
            </Button>
            <Button variant="outline" onClick={() => setTestOpen(true)} disabled={!isConfigured || !form.enabled}>
              <Send className="w-4 h-4 mr-1.5" />Send test email
            </Button>
          </div>

          {!isConfigured && (
            <div className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning/5 p-3 text-xs text-foreground/85">
              <Mail className="w-3.5 h-3.5 text-warning shrink-0 mt-0.5" />
              <span>Save your settings first, then enable email sending, then send a test.</span>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={testOpen} onOpenChange={setTestOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Send test email</DialogTitle>
            <DialogDescription>We'll send a small confirmation message using the current settings.</DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">Send to</label>
            <Input value={testAddress} onChange={(e) => setTestAddress(e.target.value)} type="email" placeholder="you@yourdomain.com" autoFocus />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setTestOpen(false)}>Cancel</Button>
            <Button onClick={handleTest} disabled={testMut.isPending}>
              {testMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Send test"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

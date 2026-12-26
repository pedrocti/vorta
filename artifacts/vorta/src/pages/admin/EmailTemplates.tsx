import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Loader2, Send, Shield, User } from "lucide-react";
import { toast } from "sonner";
import {
  useAdminListEmailTemplates, useAdminGetEmailTemplate, useAdminSendEmailTemplateTest, useGetMe,
  type EmailTemplateSummary,
} from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const AREA_ORDER = ["Account", "Deposits", "Withdrawals", "KYC", "Transfers", "Concierge", "Cards", "Support", "Payment links", "Loans", "System"];

function AudiencePill({ audience }: { audience: string }) {
  const admin = audience === "ADMIN";
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium uppercase tracking-[0.06em]",
      admin ? "bg-white/[0.06] text-muted-foreground" : "bg-primary/10 text-primary")}>
      {admin ? <Shield className="w-3 h-3" /> : <User className="w-3 h-3" />}{admin ? "Admins" : "User"}
    </span>
  );
}

// Every email the platform sends: what triggers it, who gets it, and a live
// preview with sample data. Wording is changed in the template file shown.
export default function AdminEmailTemplates() {
  const { data, isLoading } = useAdminListEmailTemplates();
  const templates = data?.templates ?? [];
  const [selected, setSelected] = useState<string | null>(null);
  const [filter, setFilter] = useState<"ALL" | "USER" | "ADMIN">("ALL");

  useEffect(() => {
    if (!selected && templates.length && window.matchMedia("(min-width: 1024px)").matches) setSelected(templates[0]!.key);
  }, [templates, selected]);

  const groups = useMemo(() => {
    const shown = templates.filter((t) => filter === "ALL" || t.audience === filter);
    return AREA_ORDER.map((area) => ({ area, items: shown.filter((t) => t.area === area) })).filter((g) => g.items.length);
  }, [templates, filter]);

  const userCount = templates.filter((t) => t.audience === "USER").length;

  return (
    <div className="space-y-6 page-enter">
      <PageHeader title="Email Templates"
        description={isLoading ? "Every email Vorta sends." : `Every email Vorta sends: ${templates.length} in total, ${userCount} to users and ${templates.length - userCount} to admins. Previews use sample data.`} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)] lg:items-start">
        <div className={cn("space-y-4", selected && "hidden lg:block")}>
          <div className="flex gap-1.5" role="tablist" aria-label="Who receives it">
            {([["ALL", "All"], ["USER", "To users"], ["ADMIN", "To admins"]] as const).map(([k, l]) => (
              <button key={k} role="tab" aria-selected={filter === k} onClick={() => setFilter(k)}
                className={cn("rounded-full px-3 py-1.5 text-xs font-medium", filter === k ? "bg-primary/15 text-primary" : "bg-white/[0.04] text-muted-foreground hover:bg-white/[0.07]")}>
                {l}
              </button>
            ))}
          </div>
          {isLoading ? <Skeleton className="h-96 w-full rounded-xl" /> : groups.map((g) => (
            <div key={g.area}>
              <div className="text-[11px] uppercase tracking-[0.1em] text-muted-foreground px-1 mb-1.5">{g.area}</div>
              <Card className="bg-card/50 border-border/50 overflow-hidden">
                <ul className="divide-y divide-border/50">
                  {g.items.map((t) => (
                    <li key={t.key}>
                      <button onClick={() => setSelected(t.key)}
                        className={cn("w-full text-left px-4 py-3 hover:bg-white/[0.03] transition-colors", selected === t.key && "bg-primary/[0.07]")}>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium">{t.name}</span>
                          <AudiencePill audience={t.audience} />
                        </div>
                        <div className="text-xs text-muted-foreground mt-1 line-clamp-1">{t.subject}</div>
                      </button>
                    </li>
                  ))}
                </ul>
              </Card>
            </div>
          ))}
        </div>

        {selected ? <TemplateDetail key={selected} summary={templates.find((t) => t.key === selected)} templateKey={selected} onBack={() => setSelected(null)} /> : (
          <div className="hidden lg:block text-sm text-muted-foreground">Choose an email to preview it.</div>
        )}
      </div>
    </div>
  );
}

function TemplateDetail({ templateKey, summary, onBack }: { templateKey: string; summary?: EmailTemplateSummary; onBack: () => void }) {
  const { data: t, isLoading } = useAdminGetEmailTemplate(templateKey);
  const { data: me } = useGetMe();
  const send = useAdminSendEmailTemplateTest();
  const [view, setView] = useState<"html" | "text">("html");
  const [to, setTo] = useState("");
  useEffect(() => { if (me?.email && !to) setTo(me.email); }, [me, to]);

  const sendSample = () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to.trim())) { toast.error("Enter a valid email address"); return; }
    send.mutate({ key: templateKey, data: { toAddress: to.trim() } }, {
      onSuccess: (r) => (r.success ? toast.success(r.message) : toast.error(r.message || "Send failed")),
      onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Send failed"),
    });
  };

  const info = t ?? summary;
  return (
    <div className="space-y-4 min-w-0">
      <button onClick={onBack} className="lg:hidden inline-flex items-center gap-1.5 text-sm text-muted-foreground"><ArrowLeft className="w-4 h-4" />All emails</button>
      <Card className="bg-card/50 border-border/50">
        <CardContent className="p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">{info?.name ?? "…"}</h2>
              <p className="text-sm text-muted-foreground mt-1">{info?.trigger}</p>
            </div>
            {info && <AudiencePill audience={info.audience} />}
          </div>
          <dl className="grid gap-3 text-sm sm:grid-cols-[120px_minmax(0,1fr)]">
            <dt className="text-muted-foreground">Sent to</dt>
            <dd>{info?.audience === "ADMIN" ? "Every active admin account" : "The user it's about"}</dd>
            <dt className="text-muted-foreground">Subject</dt>
            <dd className="font-medium break-words">{info?.subject}</dd>
            <dt className="text-muted-foreground">Template file</dt>
            <dd className="font-mono text-xs break-all text-muted-foreground">{info?.file}</dd>
          </dl>
          <div className="flex flex-col sm:flex-row gap-2 pt-1">
            <Input type="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder="you@vortahive.com" aria-label="Send a sample to" className="sm:max-w-xs" />
            <Button variant="outline" onClick={sendSample} disabled={send.isPending}>
              {send.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Send className="w-4 h-4 mr-1.5" />Send me this sample</>}
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="flex gap-1.5" role="tablist" aria-label="Preview">
        {([["html", "Email"], ["text", "Plain text"]] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={view === k} onClick={() => setView(k)}
            className={cn("rounded-full px-3 py-1.5 text-xs font-medium", view === k ? "bg-primary/15 text-primary" : "bg-white/[0.04] text-muted-foreground hover:bg-white/[0.07]")}>
            {l}
          </button>
        ))}
      </div>
      {isLoading || !t ? <Skeleton className="h-[560px] w-full rounded-xl" /> : view === "html" ? (
        // Sandboxed: the preview can't run scripts or reach the admin session.
        <iframe title={`Preview of ${t.name}`} sandbox="" srcDoc={t.html} className="w-full h-[640px] rounded-xl border border-border/50 bg-[#0A0A0B]" />
      ) : (
        <pre className="whitespace-pre-wrap break-words rounded-xl border border-border/50 bg-card/50 p-5 text-[13px] leading-relaxed font-mono">{t.text}</pre>
      )}
    </div>
  );
}

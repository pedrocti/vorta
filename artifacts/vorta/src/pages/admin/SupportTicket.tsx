import { useState } from "react";
import { Link, useParams } from "wouter";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Loader2, Send } from "lucide-react";
import {
  useAdminGetSupportTicket, useAdminReplySupportTicket, useAdminSetSupportTicketStatus,
  getAdminGetSupportTicketQueryKey, getAdminListSupportTicketsQueryKey,
} from "@workspace/api-client-react";
import type { SupportStatusRequestStatus } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusPill, Thread } from "@/components/support/SupportParts";

const errorText = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);
const panel = "bg-card/50 backdrop-blur-sm border-border/50";

export default function AdminSupportTicket() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const { data: t, isLoading } = useAdminGetSupportTicket(id!, { query: { queryKey: getAdminGetSupportTicketQueryKey(id!), refetchInterval: 20000 } });
  const replyMut = useAdminReplySupportTicket();
  const statusMut = useAdminSetSupportTicketStatus();
  const [body, setBody] = useState("");
  const [resolve, setResolve] = useState(false);

  if (isLoading || !t) return <div className="space-y-4"><Skeleton className="h-8 w-72" /><Skeleton className="h-64 w-full" /></div>;
  const refresh = () => {
    qc.invalidateQueries({ queryKey: getAdminGetSupportTicketQueryKey(t.id) });
    qc.invalidateQueries({ queryKey: getAdminListSupportTicketsQueryKey() });
  };
  const setStatus = (status: SupportStatusRequestStatus) => statusMut.mutate({ id: t.id, data: { status } }, {
    onSuccess: () => { refresh(); toast.success("Status updated"); }, onError: (err) => toast.error(errorText(err, "Couldn't update")),
  });

  return (
    <div className="space-y-5 page-enter max-w-4xl">
      <Link href="/admin/support" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="w-4 h-4" /> Support tickets</Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">{t.subject}</h1>
          <p className="text-sm text-muted-foreground mt-1">{t.reference} · {t.categoryLabel} · {t.user.name} ({t.user.email})</p>
        </div>
        <div className="flex items-center gap-2"><StatusPill status={t.status} /></div>
      </div>

      <Card className={panel}><CardContent className="p-5"><Thread messages={t.messages} mine="ADMIN" /></CardContent></Card>

      {t.status !== "CLOSED" && (
        <Card className={panel}>
          <CardContent className="p-5 space-y-3">
            <Textarea rows={5} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Reply to the customer… (they'll get it by email and in their dashboard)" />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input type="checkbox" checked={resolve} onChange={(e) => setResolve(e.target.checked)} className="accent-[hsl(var(--primary))]" />
                Mark as resolved with this reply
              </label>
              <Button disabled={!body.trim() || replyMut.isPending}
                onClick={() => replyMut.mutate({ id: t.id, data: { body: body.trim(), resolve } }, {
                  onSuccess: () => { setBody(""); setResolve(false); refresh(); toast.success("Reply sent"); },
                  onError: (err) => toast.error(errorText(err, "Couldn't send")),
                })}>
                {replyMut.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />} Send reply
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="flex flex-wrap gap-2 text-sm">
        <span className="text-muted-foreground self-center mr-1">Set status:</span>
        {(["OPEN", "PENDING_USER", "RESOLVED", "CLOSED"] as const).filter((s) => s !== t.status).map((s) => (
          <Button key={s} variant="outline" size="sm" disabled={statusMut.isPending} onClick={() => setStatus(s)}>
            {s === "OPEN" ? "Waiting for us" : s === "PENDING_USER" ? "Waiting for user" : s === "RESOLVED" ? "Resolved" : "Close"}
          </Button>
        ))}
      </div>
    </div>
  );
}

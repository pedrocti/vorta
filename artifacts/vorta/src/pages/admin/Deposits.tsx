import { useState } from "react";
import { format } from "date-fns";
import { Inbox, Check, X, Loader2, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  useAdminListPendingDeposits,
  useAdminApproveDeposit,
  useAdminRejectDeposit,
  getAdminListPendingDepositsQueryKey,
} from "@workspace/api-client-react";
import type { PendingDeposit } from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";

export default function AdminDeposits() {
  const queryClient = useQueryClient();
  const { data: pending, isLoading } = useAdminListPendingDeposits({
    query: {
      queryKey: getAdminListPendingDepositsQueryKey(),
      refetchInterval: 15000,
    },
  });
  const approveMut = useAdminApproveDeposit();
  const rejectMut = useAdminRejectDeposit();

  const [selected, setSelected] = useState<PendingDeposit | null>(null);
  const [mode, setMode] = useState<"approve" | "reject" | null>(null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");

  const refresh = () => queryClient.invalidateQueries({ queryKey: getAdminListPendingDepositsQueryKey() });

  const openApprove = (d: PendingDeposit) => {
    setSelected(d); setMode("approve"); setAmount(""); setNote("");
  };
  const openReject = (d: PendingDeposit) => {
    setSelected(d); setMode("reject"); setReason("");
  };
  const close = () => { setSelected(null); setMode(null); };

  const handleApprove = () => {
    if (!selected) return;
    if (!amount || !/^[0-9]+(\.[0-9]+)?$/.test(amount) || parseFloat(amount) <= 0) {
      toast.error("Enter a positive numeric amount (e.g. 100.50)");
      return;
    }
    approveMut.mutate(
      { transactionId: selected.transactionId, data: { amount, note: note || null } },
      {
        onSuccess: () => { toast.success("Deposit approved"); close(); refresh(); },
        onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Approve failed"),
      },
    );
  };

  const handleReject = () => {
    if (!selected) return;
    if (!reason.trim()) { toast.error("A rejection reason is required"); return; }
    rejectMut.mutate(
      { transactionId: selected.transactionId, data: { reason: reason.trim() } },
      {
        onSuccess: () => { toast.success("Deposit rejected"); close(); refresh(); },
        onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Reject failed"),
      },
    );
  };

  return (
    <div className="space-y-6 page-enter">
      <PageHeader
        title="Pending Deposits"
        description="Approve or reject deposits users have marked as sent."
      />

      <Card className="bg-card/50 backdrop-blur-sm border-border/50">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-3">
              {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-24 w-full rounded-lg" />)}
            </div>
          ) : !pending || pending.length === 0 ? (
            <EmptyState
              icon={Inbox} title="No pending deposits"
              description="When users mark a deposit as sent, it'll appear here for review."
              className="border-0 rounded-none bg-transparent"
            />
          ) : (
            <div className="divide-y divide-border/50">
              {pending.map((d) => (
                <div key={d.transactionId} className="p-5">
                  <div className="flex items-start justify-between gap-4 mb-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-mono text-sm font-semibold">{d.asset}</span>
                        <span className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground px-2 py-0.5 rounded-full bg-secondary/50 border border-border/50">
                          {d.network}
                        </span>
                      </div>
                      <div className="text-sm font-medium text-foreground">
                        {d.userName || d.userEmail}
                      </div>
                      <div className="text-xs text-muted-foreground">{d.userEmail}</div>
                    </div>
                    <div className="text-right text-xs text-muted-foreground">
                      {format(new Date(d.userConfirmedAt), "MMM d, HH:mm")}
                    </div>
                  </div>

                  <div className="rounded-lg border border-border/60 bg-secondary/20 p-3 mb-3 space-y-1.5">
                    <div className="flex items-baseline gap-2 text-xs">
                      <span className="text-muted-foreground w-24 shrink-0">Receiving</span>
                      <code className="font-mono text-foreground break-all">{d.address}</code>
                    </div>
                    {d.txHash && (
                      <div className="flex items-baseline gap-2 text-xs">
                        <span className="text-muted-foreground w-24 shrink-0">Tx hash</span>
                        <code className="font-mono text-foreground break-all">{d.txHash}</code>
                      </div>
                    )}
                    {d.userNote && (
                      <div className="flex items-baseline gap-2 text-xs">
                        <span className="text-muted-foreground w-24 shrink-0">User note</span>
                        <span className="text-foreground/90">{d.userNote}</span>
                      </div>
                    )}
                    <div className="flex items-baseline gap-2 text-xs">
                      <span className="text-muted-foreground w-24 shrink-0">Session</span>
                      <code className="font-mono text-muted-foreground">{d.sessionId}</code>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => openApprove(d)} disabled={approveMut.isPending || rejectMut.isPending}>
                      <Check className="w-3.5 h-3.5 mr-1.5" />Approve
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => openReject(d)} disabled={approveMut.isPending || rejectMut.isPending}>
                      <X className="w-3.5 h-3.5 mr-1.5" />Reject
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={mode === "approve"} onOpenChange={(o) => !o && close()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Approve deposit</DialogTitle>
            <DialogDescription>
              {selected && <>Credit <span className="font-mono">{selected.userEmail}</span> for the <span className="font-mono">{selected.asset}</span> on <span className="font-mono">{selected.network}</span> deposit.</>}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">
                Amount to credit (in USDT)
              </label>
              <Input value={amount} onChange={(e) => setAmount(e.target.value)}
                placeholder="100.50" className="font-mono" autoFocus />
              <p className="text-[11px] text-muted-foreground mt-1.5">
                The user's USDT wallet will be credited by this amount.
              </p>
            </div>
            <div>
              <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">
                Note for user (optional)
              </label>
              <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2}
                placeholder="Anything they should know?" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={close}>Cancel</Button>
            <Button onClick={handleApprove} disabled={approveMut.isPending}>
              {approveMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Confirm approval"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={mode === "reject"} onOpenChange={(o) => !o && close()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject deposit</DialogTitle>
            <DialogDescription>
              {selected && <>The user will be emailed with the reason. This can't be undone.</>}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">
                Reason (required)
              </label>
              <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={4}
                placeholder="e.g. Could not verify the on-chain transaction. Please reach out to support with the transaction hash." autoFocus />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={close}>Cancel</Button>
            <Button onClick={handleReject} disabled={rejectMut.isPending}
              className="bg-danger hover:bg-danger/90 text-danger-foreground">
              {rejectMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Send rejection"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

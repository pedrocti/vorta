import { useState } from "react";
import { format } from "date-fns";
import { Inbox, Check, X, Loader2, ShieldCheck, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  useAdminListPendingWithdrawals,
  useAdminApproveWithdrawal,
  useAdminRejectWithdrawal,
  getAdminListPendingWithdrawalsQueryKey,
} from "@workspace/api-client-react";
import type { AdminWithdrawalView } from "@workspace/api-client-react";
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
import { cn } from "@/lib/utils";

export default function AdminWithdrawals() {
  const queryClient = useQueryClient();
  const { data: pending, isLoading } = useAdminListPendingWithdrawals({
    query: {
      queryKey: getAdminListPendingWithdrawalsQueryKey(),
      refetchInterval: 15000,
    },
  });
  const approveMut = useAdminApproveWithdrawal();
  const rejectMut = useAdminRejectWithdrawal();

  const [selected, setSelected] = useState<AdminWithdrawalView | null>(null);
  const [mode, setMode] = useState<"approve" | "reject" | null>(null);
  const [txHash, setTxHash] = useState("");
  const [adminNotes, setAdminNotes] = useState("");
  const [reason, setReason] = useState("");

  const refresh = () => queryClient.invalidateQueries({ queryKey: getAdminListPendingWithdrawalsQueryKey() });

  const openApprove = (w: AdminWithdrawalView) => {
    setSelected(w); setMode("approve"); setTxHash(""); setAdminNotes("");
  };
  const openReject = (w: AdminWithdrawalView) => {
    setSelected(w); setMode("reject"); setReason("");
  };
  const close = () => { setSelected(null); setMode(null); };

  const handleApprove = () => {
    if (!selected) return;
    if (!txHash.trim()) { toast.error("Transaction hash required"); return; }
    approveMut.mutate(
      { id: selected.id, data: { txHash: txHash.trim(), adminNotes: adminNotes.trim() || null } },
      {
        onSuccess: () => { toast.success("Withdrawal approved"); close(); refresh(); },
        onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Approve failed"),
      },
    );
  };

  const handleReject = () => {
    if (!selected) return;
    if (!reason.trim()) { toast.error("Rejection reason required"); return; }
    rejectMut.mutate(
      { id: selected.id, data: { reason: reason.trim() } },
      {
        onSuccess: () => { toast.success("Withdrawal rejected and refunded"); close(); refresh(); },
        onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Reject failed"),
      },
    );
  };

  return (
    <div className="space-y-6 page-enter">
      <PageHeader
        title="Pending Withdrawals"
        description="Review and process user withdrawal requests. Balances are already debited; rejections refund automatically."
      />

      <Card className="bg-card/50 backdrop-blur-sm border-border/50">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-3">
              {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-32 w-full rounded-lg" />)}
            </div>
          ) : !pending || pending.length === 0 ? (
            <EmptyState
              icon={Inbox} title="No pending withdrawals"
              description="When users submit withdrawal requests, they'll appear here for review."
              className="border-0 rounded-none bg-transparent"
            />
          ) : (
            <div className="divide-y divide-border/50">
              {pending.map((w) => {
                const isVerified = w.kycStatus === "APPROVED";
                return (
                  <div key={w.id} className="p-5">
                    <div className="flex items-start justify-between gap-4 mb-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-mono text-sm font-semibold">
                            {w.amount} {w.asset}
                          </span>
                          <span className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground px-2 py-0.5 rounded-full bg-secondary/50 border border-border/50">
                            {w.network}
                          </span>
                          <span className={cn(
                            "inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.1em] px-2 py-0.5 rounded-full border",
                            isVerified
                              ? "bg-success/10 border-success/30 text-success"
                              : "bg-warning/10 border-warning/30 text-warning",
                          )}>
                            {isVerified ? <ShieldCheck className="w-3 h-3" /> : <ShieldAlert className="w-3 h-3" />}
                            {isVerified ? "KYC verified" : "KYC " + w.kycStatus.toLowerCase()}
                          </span>
                        </div>
                        <div className="text-sm font-medium text-foreground">{w.userName || w.userEmail}</div>
                        <div className="text-xs text-muted-foreground">{w.userEmail}</div>
                      </div>
                      <div className="text-right text-xs text-muted-foreground shrink-0">
                        {format(new Date(w.createdAt), "MMM d, HH:mm")}
                      </div>
                    </div>

                    <div className="rounded-lg border border-border/60 bg-secondary/20 p-3 mb-3 space-y-1.5">
                      <div className="flex items-baseline gap-2 text-xs">
                        <span className="text-muted-foreground w-24 shrink-0">Destination</span>
                        <code className="font-mono text-foreground break-all">{w.destinationAddress}</code>
                      </div>
                      <div className="flex items-baseline gap-2 text-xs">
                        <span className="text-muted-foreground w-24 shrink-0">Reference</span>
                        <code className="font-mono text-foreground">{w.reference}</code>
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => openApprove(w)} disabled={approveMut.isPending || rejectMut.isPending}>
                        <Check className="w-3.5 h-3.5 mr-1.5" />Approve
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => openReject(w)} disabled={approveMut.isPending || rejectMut.isPending}>
                        <X className="w-3.5 h-3.5 mr-1.5" />Reject &amp; refund
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={mode === "approve"} onOpenChange={(o) => !o && close()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Approve withdrawal</DialogTitle>
            <DialogDescription>
              {selected && <>
                Confirm that you've sent <span className="font-mono">{selected.amount} {selected.asset}</span> on{" "}
                <span className="font-mono">{selected.network}</span> to{" "}
                <span className="font-mono break-all">{selected.destinationAddress}</span>. The user has already been debited.
              </>}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">
                Transaction hash (required)
              </label>
              <Input value={txHash} onChange={(e) => setTxHash(e.target.value)}
                placeholder="0x... or T..." className="font-mono text-xs" autoFocus />
              <p className="text-[11px] text-muted-foreground mt-1.5">
                Paste the on-chain transaction hash so the user can verify on a block explorer.
              </p>
            </div>
            <div>
              <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">
                Note for user (optional)
              </label>
              <Textarea value={adminNotes} onChange={(e) => setAdminNotes(e.target.value)} rows={2}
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
            <DialogTitle>Reject withdrawal</DialogTitle>
            <DialogDescription>
              The user will be emailed with the reason and the full amount will be refunded to their balance.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">
                Reason (required)
              </label>
              <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={4}
                placeholder="e.g. Destination address didn't match our records. Please reach out to support." autoFocus />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={close}>Cancel</Button>
            <Button onClick={handleReject} disabled={rejectMut.isPending}
              className="bg-danger hover:bg-danger/90 text-danger-foreground">
              {rejectMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Reject and refund"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

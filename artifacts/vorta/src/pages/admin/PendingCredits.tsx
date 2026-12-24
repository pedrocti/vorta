import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { format } from "date-fns";
import { Clock, Loader2, Inbox } from "lucide-react";
import {
  useAdminListPendingCredits,
  useAdminReleasePendingTransaction,
  useAdminCancelPendingCredit,
  getAdminListPendingCreditsQueryKey,
} from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { MoneyDisplay } from "@/components/shared/MoneyDisplay";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";

type CancelTarget = { id: string; userEmail: string; amount: string; currency: string };

export default function AdminPendingCredits() {
  const qc = useQueryClient();
  const { data, isLoading } = useAdminListPendingCredits();
  const releaseMut = useAdminReleasePendingTransaction();
  const cancelMut = useAdminCancelPendingCredit();
  const [cancelTarget, setCancelTarget] = useState<CancelTarget | null>(null);
  const [cancelReason, setCancelReason] = useState("");

  const handleCancel = () => {
    if (!cancelTarget) return;
    if (!cancelReason.trim()) {
      toast.error("Give a reason for cancelling this credit");
      return;
    }
    cancelMut.mutate({ id: cancelTarget.id, data: { reason: cancelReason.trim() } }, {
      onSuccess: () => {
        toast.success(`Pending credit for ${cancelTarget.userEmail} cancelled`);
        setCancelTarget(null);
        setCancelReason("");
        qc.invalidateQueries({ queryKey: getAdminListPendingCreditsQueryKey() });
      },
      onError: (err: any) => toast.error(err.message || "Failed to cancel"),
    });
  };

  const handleRelease = (id: string, userEmail: string) => {
    releaseMut.mutate({ id }, {
      onSuccess: () => {
        toast.success(`Released to ${userEmail}'s balance`);
        qc.invalidateQueries({ queryKey: getAdminListPendingCreditsQueryKey() });
      },
      onError: (err: any) => toast.error(err.message || "Failed to release"),
    });
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-56" />
        {[0, 1, 2].map((i) => <Skeleton key={i} className="h-20 w-full rounded-xl" />)}
      </div>
    );
  }

  const items = data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pending Credits"
        description="Admin-initiated credits held as pending, awaiting release to spendable balance."
      />

      {items.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="Nothing pending"
          description="Every admin credit has been released or none exist yet."
        />
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <Card key={item.id} className="border-warning/30 bg-warning/5">
              <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="flex items-start gap-3 flex-1 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-warning/15 border border-warning/30 flex items-center justify-center shrink-0">
                    <Clock className="w-4 h-4 text-warning" strokeWidth={1.75} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-semibold text-foreground">{item.userName || item.userEmail}</div>
                    <div className="text-[11.5px] text-muted-foreground truncate">{item.userEmail}</div>
                    <div className="text-[12px] text-warning mt-1">
                      {item.description || "No source provided"}
                    </div>
                    <div className="text-[10.5px] text-muted-foreground mt-1">
                      {format(new Date(item.createdAt), "MMM d, yyyy · h:mm a")}
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between sm:flex-col sm:items-end gap-2 shrink-0">
                  <MoneyDisplay value={item.amount} currency={item.currency} size="md" />
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => { setCancelReason(""); setCancelTarget({ id: item.id, userEmail: item.userEmail, amount: item.amount, currency: item.currency }); }}
                      disabled={releaseMut.isPending || cancelMut.isPending}
                      className="h-8"
                    >
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => handleRelease(item.id, item.userEmail)}
                      disabled={releaseMut.isPending || cancelMut.isPending}
                      className="h-8"
                    >
                      {releaseMut.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Release"}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={!!cancelTarget} onOpenChange={(o) => !o && setCancelTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel pending credit</DialogTitle>
            <DialogDescription>
              {cancelTarget ? `${cancelTarget.amount} ${cancelTarget.currency} for ${cancelTarget.userEmail} will not be paid. Their spendable balance does not change.` : ""}
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            rows={2}
            placeholder="Reason, recorded in the audit log"
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setCancelTarget(null)}>Keep it</Button>
            <Button variant="destructive" onClick={handleCancel} disabled={cancelMut.isPending}>
              {cancelMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Cancel credit"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

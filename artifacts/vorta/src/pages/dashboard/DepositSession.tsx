import { useState } from "react";
import { useParams, useLocation, Link } from "wouter";
import { AlertTriangle, ArrowLeft, Loader2, RotateCw } from "lucide-react";
import { toast } from "sonner";
import {
  useGetDepositSession,
  useCreateDepositSession,
  useCancelDepositSession,
  useConfirmDepositSent,
  getGetDepositSessionQueryKey,
  getListDepositSessionsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { CountdownTimer } from "@/components/shared/CountdownTimer";
import { CopyButton } from "@/components/shared/CopyButton";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export default function DepositSession() {
  const params = useParams<{ id: string }>();
  const id = params.id!;
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();

  const { data: session, isLoading } = useGetDepositSession(id, {
    query: {
      queryKey: getGetDepositSessionQueryKey(id),
      refetchInterval: 10000,
    },
  });

  const createSession = useCreateDepositSession();
  const cancelSession = useCancelDepositSession();
  const confirmSent = useConfirmDepositSent();

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [txHash, setTxHash] = useState("");
  const [note, setNote] = useState("");

  if (isLoading || !session) return <SessionSkeleton />;

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: getGetDepositSessionQueryKey(id) });
    queryClient.invalidateQueries({ queryKey: getListDepositSessionsQueryKey() });
  };

  const handleStartAgain = () => {
    createSession.mutate(
      { data: { asset: session.asset, network: session.network } },
      {
        onSuccess: (s) => { setLocation(`/deposit/sessions/${s.id}`); },
        onError: (err: unknown) => {
          toast.error(err instanceof Error ? err.message : "Failed to restart session");
        },
      },
    );
  };

  const handleCancel = () => {
    cancelSession.mutate(
      { id },
      {
        onSuccess: () => { toast.success("Session cancelled"); invalidate(); },
        onError: (err: unknown) => {
          toast.error(err instanceof Error ? err.message : "Failed to cancel");
        },
      },
    );
  };

  const handleConfirmSent = () => {
    confirmSent.mutate(
      { id, data: { txHash: txHash || null, note: note || null } },
      {
        onSuccess: () => {
          toast.success("Marked as sent. An admin will review shortly.");
          setConfirmOpen(false);
          setTxHash("");
          setNote("");
          invalidate();
        },
        onError: (err: unknown) => {
          toast.error(err instanceof Error ? err.message : "Failed to confirm");
        },
      },
    );
  };

  const isActive = session.status === "ACTIVE";
  const isExpired = session.status === "EXPIRED";
  const isConfirmed = session.status === "CONFIRMED";
  const isCancelled = session.status === "CANCELLED";

  return (
    <div className="space-y-6 page-enter">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/deposit/crypto"><ArrowLeft className="w-4 h-4 mr-1" />Back</Link>
        </Button>
      </div>

      <PageHeader
        title={`Send ${session.asset}`}
        description={`Send only ${session.asset} on the ${session.network} network to the address below.`}
        actions={<StatusBadge status={session.status} />}
      />

      <Card className="bg-card/50 backdrop-blur-sm border-border/50">
        <CardContent className="p-6 space-y-6">
          <div className="flex flex-col items-center gap-4">
            {session.qrData ? (
              <div className="bg-white p-3 rounded-xl">
                <img src={session.qrData} alt="Deposit address QR code" className="w-56 h-56" />
              </div>
            ) : (
              <Skeleton className="w-56 h-56 rounded-xl" />
            )}
            <div className="w-full max-w-md">
              <div className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground mb-1.5">
                Receiving address
              </div>
              <div className="flex items-center gap-2 rounded-lg border border-border/60 bg-secondary/30 px-3 py-2.5">
                <code className="font-mono text-xs sm:text-sm break-all flex-1 text-foreground">
                  {session.address}
                </code>
                <CopyButton value={session.address} />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="rounded-lg border border-border/60 bg-secondary/20 p-3">
              <div className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground mb-1">
                Time remaining
              </div>
              <CountdownTimer expiresAt={session.expiresAt} />
            </div>
            <div className="rounded-lg border border-border/60 bg-secondary/20 p-3">
              <div className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground mb-1">
                Minimum deposit
              </div>
              <div className="font-mono text-base font-medium">
                {session.minDeposit} {session.asset}
              </div>
            </div>
          </div>

          <div className="flex gap-2.5 rounded-lg border border-warning/30 bg-warning/5 p-3">
            <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" />
            <div className="text-xs text-foreground/85 leading-relaxed">
              Send only <span className="font-mono font-semibold">{session.asset}</span> on the{" "}
              <span className="font-mono font-semibold">{session.network}</span> network.
              Sending the wrong asset or network may result in permanent loss.
            </div>
          </div>

          {isExpired && (
            <div className="text-xs text-muted-foreground text-center">
              This session has expired. Funds sent late may still arrive — contact support if needed.
              Or start a new session below.
            </div>
          )}
          {isConfirmed && (
            <div className="text-xs text-center text-foreground/85 rounded-lg border border-success/30 bg-success/5 p-3">
              You've marked this deposit as sent. An admin will review and credit your wallet soon.
              You'll receive an email when it's processed.
            </div>
          )}
          {isCancelled && (
            <div className="text-xs text-muted-foreground text-center">
              This session was cancelled.
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2">
            {(isActive || isExpired) && (
              <Button className="flex-1" onClick={() => setConfirmOpen(true)} disabled={isConfirmed}>
                I've sent it
              </Button>
            )}
            {!isActive && !isConfirmed && (
              <Button variant="outline" className="flex-1" onClick={handleStartAgain} disabled={createSession.isPending}>
                {createSession.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <><RotateCw className="w-4 h-4 mr-1.5" />Start again</>
                )}
              </Button>
            )}
            {isActive && (
              <Button variant="ghost" className="text-muted-foreground hover:text-foreground" onClick={handleCancel} disabled={cancelSession.isPending}>
                {cancelSession.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Cancel session"}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mark deposit as sent</DialogTitle>
            <DialogDescription>
              Adding the transaction hash speeds up admin verification but isn't required.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">
                Transaction hash (optional)
              </label>
              <Input value={txHash} onChange={(e) => setTxHash(e.target.value)}
                placeholder="e.g. 0xabc... or TXyz..." className="font-mono text-xs" />
            </div>
            <div>
              <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">
                Note for admin (optional)
              </label>
              <Textarea value={note} onChange={(e) => setNote(e.target.value)}
                placeholder="Anything we should know?" rows={3} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setConfirmOpen(false)}>Cancel</Button>
            <Button onClick={handleConfirmSent} disabled={confirmSent.isPending}>
              {confirmSent.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Confirm sent"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SessionSkeleton() {
  return (
    <div className="space-y-6 page-enter">
      <Skeleton className="h-8 w-32" />
      <Card className="bg-card/50 backdrop-blur-sm border-border/50">
        <CardContent className="p-6 space-y-6">
          <div className="flex flex-col items-center gap-4">
            <Skeleton className="w-56 h-56 rounded-xl" />
            <Skeleton className="h-10 w-full max-w-md" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Skeleton className="h-16 rounded-lg" />
            <Skeleton className="h-16 rounded-lg" />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

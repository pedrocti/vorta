import { useState, useRef, useEffect } from "react";
import { useLocation, useRoute } from "wouter";
import { format } from "date-fns";
import {
  ArrowLeft, Send, Loader2, DollarSign, Check, X, User, Bot,
  Info, Gift, Plane, Ticket, Receipt, AlertTriangle, Clock,
  MessageCircle, Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetConciergeRequest,
  usePostConciergeMessage,
  useAcceptConciergeQuote,
  useCancelMyConciergeRequest,
  getGetConciergeRequestQueryKey,
  getListMyConciergeRequestsQueryKey,
} from "@workspace/api-client-react";
import type { ConciergeMessage } from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { formatConciergeDetails } from "@/lib/conciergeDetailsFormat";

const CATEGORY_ICON = {
  GIFT: Gift, FLIGHT: Plane, EVENT: Ticket, BILL_PAYMENT: Receipt,
} as const;

const STATUS_META: Record<string, { label: string; color: string }> = {
  NEW:          { label: "Submitted",       color: "bg-secondary/40 text-muted-foreground border-border/50" },
  CLARIFYING:   { label: "Team responding", color: "bg-primary/10 text-primary border-primary/30" },
  QUOTED:       { label: "Quote ready",     color: "bg-warning/10 text-warning border-warning/30" },
  PAID_HOLDING: { label: "Funds held",      color: "bg-warning/10 text-warning border-warning/30" },
  FULFILLING:   { label: "Fulfilling",      color: "bg-primary/10 text-primary border-primary/30" },
  COMPLETED:    { label: "Completed",       color: "bg-success/10 text-success border-success/30" },
  CANCELLED:    { label: "Cancelled",       color: "bg-danger/10 text-danger border-danger/30" },
};

export default function ConciergeDetail() {
  const [, params] = useRoute<{ id: string }>("/concierge/:id");
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const id = params?.id ?? "";

  const { data, isLoading } = useGetConciergeRequest(id, {
    query: {
      enabled: !!id,
      queryKey: getGetConciergeRequestQueryKey(id),
      refetchInterval: 15000,
    },
  });

  const postMut = usePostConciergeMessage();
  const acceptMut = useAcceptConciergeQuote();
  const cancelMut = useCancelMyConciergeRequest();

  const [messageBody, setMessageBody] = useState("");
  const [showAcceptDialog, setShowAcceptDialog] = useState(false);
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [cancelReason, setCancelReason] = useState("");

  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [data?.messages.length]);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: getGetConciergeRequestQueryKey(id) });
    queryClient.invalidateQueries({ queryKey: getListMyConciergeRequestsQueryKey() });
  };

  const handlePost = () => {
    if (!messageBody.trim()) return;
    postMut.mutate({ id, data: { body: messageBody.trim() } }, {
      onSuccess: () => { setMessageBody(""); refresh(); },
      onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Failed to post"),
    });
  };

  const handleAccept = () => {
    acceptMut.mutate({ id }, {
      onSuccess: () => {
        toast.success("Quote accepted. Funds held.");
        setShowAcceptDialog(false);
        refresh();
      },
      onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Failed"),
    });
  };

  const handleCancel = () => {
    cancelMut.mutate({ id, data: { reason: cancelReason.trim() || null } }, {
      onSuccess: () => {
        toast.success("Request cancelled");
        setShowCancelDialog(false); setCancelReason("");
        refresh();
      },
      onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Failed"),
    });
  };

  if (isLoading || !data) {
    return (
      <div className="space-y-6 page-enter">
        <Button variant="ghost" size="sm" onClick={() => setLocation("/concierge")}>
          <ArrowLeft className="w-4 h-4 mr-1" /> My requests
        </Button>
        <Skeleton className="h-40 rounded-2xl" />
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    );
  }

  const { request, messages } = data;
  const statusMeta = STATUS_META[request.status];
  const CategoryIcon = CATEGORY_ICON[request.category as keyof typeof CATEGORY_ICON] ?? Info;

  const canReply = request.status !== "COMPLETED" && request.status !== "CANCELLED";
  const canAccept = request.status === "QUOTED";
  const canCancel = request.status === "NEW" || request.status === "CLARIFYING" || request.status === "QUOTED";

  return (
    <div className="space-y-6 page-enter">
      <Button variant="ghost" size="sm" onClick={() => setLocation("/concierge")}>
        <ArrowLeft className="w-4 h-4 mr-1" /> My requests
      </Button>

      <PageHeader
        title={request.title}
        description={`${request.category.replace(/_/g, " ").toLowerCase()} · submitted ${format(new Date(request.createdAt), "MMM d, yyyy")}`}
        actions={
          <span className={cn(
            "inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.1em] px-2 py-0.5 rounded-full border font-medium",
            statusMeta?.color,
          )}>
            {statusMeta?.label ?? request.status}
          </span>
        }
      />

      {/* Quote acceptance banner — the primary call-to-action when a quote is live */}
      {canAccept && (
        <Card className="bg-primary/5 backdrop-blur-sm border-primary/30 overflow-hidden">
          <CardContent className="p-5">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-primary/20 border border-primary/40 flex items-center justify-center shrink-0">
                <DollarSign className="w-5 h-5 text-primary" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold tracking-tight mb-0.5">
                  Quote ready: {request.quotedAmount} USDT
                </div>
                {request.quoteNotes && (
                  <div className="text-xs text-muted-foreground leading-relaxed mb-2">{request.quoteNotes}</div>
                )}
                <div className="text-[11px] text-muted-foreground leading-relaxed">
                  Accepting this quote will hold {request.quotedAmount} USDT from your balance. If we cannot fulfill, the funds are refunded in full.
                </div>
              </div>
            </div>
            <div className="flex gap-2 mt-4 justify-end">
              {canCancel && (
                <Button variant="ghost" size="sm" onClick={() => setShowCancelDialog(true)}>
                  Cancel request
                </Button>
              )}
              <Button size="sm" onClick={() => setShowAcceptDialog(true)}>
                Accept quote
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[1fr,320px] gap-6">
        {/* Left: Conversation */}
        <Card className="bg-card/50 backdrop-blur-sm border-border/50 flex flex-col min-h-[500px] lg:h-[calc(100vh-360px)]">
          <div className="p-4 border-b border-border/40 flex items-center gap-2">
            <MessageCircle className="w-4 h-4 text-primary" />
            <h3 className="text-sm font-semibold">Conversation with Vorta</h3>
          </div>

          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.length === 0 ? (
              <div className="text-center text-xs text-muted-foreground py-12">No messages yet.</div>
            ) : (
              messages.map((m) => <MessageBubble key={m.id} message={m} />)
            )}
          </div>

          {canReply ? (
            <div className="p-3 border-t border-border/40 flex gap-2">
              <Textarea
                value={messageBody}
                onChange={(e) => setMessageBody(e.target.value)}
                placeholder="Type your message…"
                rows={2}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                    e.preventDefault();
                    handlePost();
                  }
                }}
                className="resize-none"
              />
              <Button onClick={handlePost} disabled={!messageBody.trim() || postMut.isPending} className="self-end shrink-0">
                {postMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </Button>
            </div>
          ) : (
            <div className="p-3 border-t border-border/40 text-center text-[11px] text-muted-foreground italic">
              This request is closed. Start a new one from{" "}
              <button onClick={() => setLocation("/concierge")} className="text-primary hover:underline">My requests</button>.
            </div>
          )}
        </Card>

        {/* Right: Details */}
        <div className="space-y-4">
          {canCancel && !canAccept && (
            <Card className="bg-card/50 backdrop-blur-sm border-border/50">
              <CardContent className="p-4">
                <Button variant="outline" size="sm" className="w-full text-danger border-danger/50 hover:bg-danger/10 hover:text-danger" onClick={() => setShowCancelDialog(true)}>
                  <X className="w-3.5 h-3.5 mr-1.5" /> Cancel request
                </Button>
              </CardContent>
            </Card>
          )}

          <Card className="bg-card/50 backdrop-blur-sm border-border/50">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 mb-3">
                <CategoryIcon className="w-4 h-4 text-primary" />
                <div className="text-xs uppercase tracking-[0.1em] text-muted-foreground font-semibold">Request details</div>
              </div>
              <div className="space-y-2 text-xs">
                <DetailRow label="Submitted" value={format(new Date(request.createdAt), "MMM d, yyyy 'at' HH:mm")} />
                {request.estimatedBudget && <DetailRow label="Your budget est." value={`${request.estimatedBudget} USDT`} />}
                {request.quotedAmount && <DetailRow label="Quote" value={`${request.quotedAmount} USDT`} />}
                {request.heldAmount && <DetailRow label="Funds held" value={`${request.heldAmount} USDT`} />}
                {request.completedAt && <DetailRow label="Completed" value={format(new Date(request.completedAt), "MMM d, yyyy")} />}
                {request.cancelledAt && <DetailRow label="Cancelled" value={format(new Date(request.cancelledAt), "MMM d, yyyy")} />}
                {request.cancellationReason && <DetailRow label="Cancel reason" value={request.cancellationReason} />}
              </div>

              <div className="mt-4 pt-3 border-t border-border/40">
                <div className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground mb-2">Your submission</div>
                <DetailsList category={request.category} details={request.details} />
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Accept quote confirmation */}
      <Dialog open={showAcceptDialog} onOpenChange={setShowAcceptDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Accept quote of {request.quotedAmount} USDT?</DialogTitle>
            <DialogDescription>
              {request.quotedAmount} USDT will be held from your balance. If we cannot fulfill for any reason, the full amount is refunded.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowAcceptDialog(false)}>Not yet</Button>
            <Button onClick={handleAccept} disabled={acceptMut.isPending}>
              {acceptMut.isPending && <Loader2 className="w-4 h-4 animate-spin mr-1.5" />}
              Yes, accept
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancel dialog */}
      <Dialog open={showCancelDialog} onOpenChange={setShowCancelDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel this request?</DialogTitle>
            <DialogDescription>
              This closes the request. You can start a new one anytime.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">Reason (optional)</label>
            <Textarea value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} rows={3} placeholder="Help us improve — why are you cancelling?" />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowCancelDialog(false)}>Keep request open</Button>
            <Button onClick={handleCancel} disabled={cancelMut.isPending} className="bg-danger hover:bg-danger/90 text-danger-foreground">
              {cancelMut.isPending && <Loader2 className="w-4 h-4 animate-spin mr-1.5" />}
              Confirm cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function DetailsList({ category, details }: { category: string; details: unknown }) {
  const rows = formatConciergeDetails(category, details);
  if (rows.length === 0) {
    return (
      <div className="text-[11px] text-muted-foreground italic">No submission details recorded.</div>
    );
  }
  return (
    <div className="space-y-2.5">
      {rows.map((r) => (
        <div key={r.label}>
          <div className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground mb-0.5">{r.label}</div>
          <div className={r.multiline ? "text-xs text-foreground whitespace-pre-wrap leading-relaxed" : "text-xs text-foreground"}>
            {r.value}
          </div>
        </div>
      ))}
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted-foreground shrink-0">{label}</span>
      <span className="text-foreground text-right break-words min-w-0">{value}</span>
    </div>
  );
}

function MessageBubble({ message }: { message: ConciergeMessage }) {
  const isUser = message.authorRole === "USER";
  const isAdmin = message.authorRole === "ADMIN";
  const isSystem = message.authorRole === "SYSTEM";

  if (isSystem) {
    return (
      <div className="flex items-center gap-2 justify-center py-2">
        <div className="text-[11px] text-muted-foreground italic bg-secondary/20 border border-border/40 rounded-full px-3 py-1 flex items-center gap-1.5">
          <Info className="w-3 h-3" />
          {message.body}
          <span className="text-muted-foreground/60 ml-1">· {format(new Date(message.createdAt), "MMM d, HH:mm")}</span>
        </div>
      </div>
    );
  }

  return (
    <div className={cn("flex gap-2", isUser ? "justify-end" : "justify-start")}>
      {isAdmin && (
        <div className="w-7 h-7 rounded-full bg-primary/20 border border-primary/40 flex items-center justify-center shrink-0">
          <Sparkles className="w-3.5 h-3.5 text-primary" />
        </div>
      )}
      <div className={cn(
        "max-w-[75%] rounded-2xl px-3 py-2 text-xs",
        isUser
          ? "bg-primary/15 border border-primary/30 text-foreground rounded-br-sm"
          : "bg-secondary/40 border border-border/40 text-foreground rounded-bl-sm",
      )}>
        <div className="whitespace-pre-wrap break-words">{message.body}</div>
        <div className="text-[10px] text-muted-foreground mt-1">
          {format(new Date(message.createdAt), "MMM d, HH:mm")}
        </div>
      </div>
      {isUser && (
        <div className="w-7 h-7 rounded-full bg-secondary/60 border border-border/50 flex items-center justify-center shrink-0">
          <User className="w-3.5 h-3.5 text-muted-foreground" />
        </div>
      )}
    </div>
  );
}

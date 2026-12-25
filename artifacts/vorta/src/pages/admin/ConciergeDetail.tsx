import { useState, useRef, useEffect } from "react";
import { useLocation, useRoute } from "wouter";
import { format } from "date-fns";
import {
  ArrowLeft, Send, Loader2, DollarSign, Check, X, Sparkles,
  Gift, Plane, Ticket, Receipt, User, Bot, AlertTriangle, ShieldCheck, ShieldAlert,
  Clock, MessageCircle, CircleDot, Info, Code2, ChevronDown} from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  useAdminGetConciergeRequest,
  useAdminPostConciergeMessage,
  useAdminQuoteConciergeRequest,
  useAdminStartFulfillingConciergeRequest,
  useAdminCompleteConciergeRequest,
  useAdminCancelRefundConciergeRequest,
  getAdminGetConciergeRequestQueryKey,
  getAdminListConciergeRequestsQueryKey,
} from "@workspace/api-client-react";
import type { ConciergeMessage } from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  NEW:          { label: "New",              color: "bg-primary/10 text-primary border-primary/30" },
  CLARIFYING:   { label: "Clarifying",       color: "bg-primary/10 text-primary border-primary/30" },
  QUOTED:       { label: "Quote sent",       color: "bg-warning/10 text-warning border-warning/30" },
  PAID_HOLDING: { label: "Paid (holding)",   color: "bg-warning/10 text-warning border-warning/30" },
  FULFILLING:   { label: "Fulfilling",       color: "bg-primary/10 text-primary border-primary/30" },
  COMPLETED:    { label: "Completed",        color: "bg-success/10 text-success border-success/30" },
  CANCELLED:    { label: "Cancelled",        color: "bg-danger/10 text-danger border-danger/30" },
};

export default function AdminConciergeDetail() {
  const [, params] = useRoute<{ id: string }>("/admin/concierge/:id");
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const id = params?.id ?? "";

  const { data, isLoading } = useAdminGetConciergeRequest(id, {
    query: {
      enabled: !!id,
      queryKey: getAdminGetConciergeRequestQueryKey(id),
      refetchInterval: 15000,
    },
  });

  const postMut = useAdminPostConciergeMessage();
  const quoteMut = useAdminQuoteConciergeRequest();
  const startMut = useAdminStartFulfillingConciergeRequest();
  const completeMut = useAdminCompleteConciergeRequest();
  const cancelMut = useAdminCancelRefundConciergeRequest();

  const [messageBody, setMessageBody] = useState("");
  const [showQuoteDialog, setShowQuoteDialog] = useState(false);
  const [quoteAmount, setQuoteAmount] = useState("");
  const [quoteNotes, setQuoteNotes] = useState("");
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [showCompleteDialog, setShowCompleteDialog] = useState(false);
  const [completeNote, setCompleteNote] = useState("");

  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [data?.messages.length]);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: getAdminGetConciergeRequestQueryKey(id) });
    queryClient.invalidateQueries({ queryKey: getAdminListConciergeRequestsQueryKey() });
  };

  const handlePost = () => {
    if (!messageBody.trim()) return;
    postMut.mutate({ id, data: { body: messageBody.trim() } }, {
      onSuccess: () => { setMessageBody(""); refresh(); },
      onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Failed to post"),
    });
  };

  const handleQuote = () => {
    if (!quoteAmount || parseFloat(quoteAmount) <= 0) { toast.error("Enter a positive amount"); return; }
    quoteMut.mutate({ id, data: { amount: quoteAmount.trim(), notes: quoteNotes.trim() || null } }, {
      onSuccess: () => {
        toast.success("Quote sent");
        setShowQuoteDialog(false); setQuoteAmount(""); setQuoteNotes("");
        refresh();
      },
      onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Failed to quote"),
    });
  };

  const handleStart = () => {
    startMut.mutate({ id }, {
      onSuccess: () => { toast.success("Marked as fulfilling"); refresh(); },
      onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Failed"),
    });
  };

  const handleComplete = () => {
    completeMut.mutate({ id, data: { note: completeNote.trim() || null } }, {
      onSuccess: () => {
        toast.success("Request completed");
        setShowCompleteDialog(false); setCompleteNote("");
        refresh();
      },
      onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Failed"),
    });
  };

  const handleCancel = () => {
    if (!cancelReason.trim()) { toast.error("Reason required"); return; }
    cancelMut.mutate({ id, data: { reason: cancelReason.trim() } }, {
      onSuccess: () => {
        toast.success("Request cancelled and refunded");
        setShowCancelDialog(false); setCancelReason("");
        refresh();
      },
      onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Failed"),
    });
  };

  if (isLoading || !data) {
    return (
      <div className="space-y-6 page-enter">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => setLocation("/admin/concierge")}>
            <ArrowLeft className="w-4 h-4 mr-1" /> Queue
          </Button>
        </div>
        <Skeleton className="h-40 rounded-2xl" />
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    );
  }

  const { request, messages } = data;
  const statusMeta = STATUS_META[request.status];
  const CategoryIcon = CATEGORY_ICON[request.category as keyof typeof CATEGORY_ICON] ?? Info;
  const isVerified = request.userKycStatus === "APPROVED";

  const canQuote = request.status === "NEW" || request.status === "CLARIFYING" || request.status === "QUOTED";
  const canStart = request.status === "PAID_HOLDING";
  const canComplete = request.status === "FULFILLING" || request.status === "PAID_HOLDING";
  const canCancel = request.status !== "COMPLETED" && request.status !== "CANCELLED";

  return (
    <div className="space-y-6 page-enter">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" onClick={() => setLocation("/admin/concierge")}>
          <ArrowLeft className="w-4 h-4 mr-1" /> Queue
        </Button>
      </div>

      <PageHeader
        title={request.title}
        description={`${request.category.replace(/_/g, " ").toLowerCase()} · ${request.userEmail}`}
        actions={
          <div className="flex items-center gap-1.5 flex-wrap">
            <Button size="sm" variant="outline" className="mr-1" onClick={() => setLocation(`/admin/payment-links/new?${new URLSearchParams({
              user: request.userId, userLabel: `${request.userName || ""} · ${request.userEmail}`.replace(/^ · /, ""), concierge: request.id,
              title: request.title, amount: request.quotedAmount ? String(Number(request.quotedAmount)) : "",
            }).toString()}`)}>
              Create payment link
            </Button>
            <span className={cn(
              "inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.1em] px-2 py-0.5 rounded-full border font-medium",
              isVerified ? "bg-success/10 border-success/30 text-success" : "bg-warning/10 border-warning/30 text-warning",
            )}>
              {isVerified ? <ShieldCheck className="w-3 h-3" /> : <ShieldAlert className="w-3 h-3" />}
              {isVerified ? "KYC verified" : "Unverified"}
            </span>
            <span className={cn("inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.1em] px-2 py-0.5 rounded-full border font-medium", statusMeta?.color)}>
              {statusMeta?.label ?? request.status}
            </span>
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-[1fr,380px] gap-6">
        {/* Left: Message thread */}
        <Card className="bg-card/50 backdrop-blur-sm border-border/50 flex flex-col min-h-[600px] lg:h-[calc(100vh-260px)]">
          <div className="p-4 border-b border-border/40 flex items-center gap-2">
            <MessageCircle className="w-4 h-4 text-primary" />
            <h3 className="text-sm font-semibold">Conversation</h3>
            <span className="text-[11px] text-muted-foreground ml-auto">{messages.length} message{messages.length === 1 ? "" : "s"}</span>
          </div>

          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.length === 0 ? (
              <div className="text-center text-xs text-muted-foreground py-12">No messages yet.</div>
            ) : (
              messages.map((m) => <MessageBubble key={m.id} message={m} />)
            )}
          </div>

          <div className="p-3 border-t border-border/40 flex gap-2">
            <Textarea
              value={messageBody}
              onChange={(e) => setMessageBody(e.target.value)}
              placeholder="Reply to user…"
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
        </Card>

        {/* Right: Actions + details */}
        <div className="space-y-4">
          <Card className="bg-card/50 backdrop-blur-sm border-border/50">
            <CardContent className="p-4 space-y-2">
              <div className="text-xs uppercase tracking-[0.1em] text-muted-foreground font-semibold mb-2">Actions</div>
              {canQuote && (
                <Button className="w-full justify-start" size="sm" onClick={() => {
                  setQuoteAmount(request.quotedAmount ?? "");
                  setQuoteNotes(request.quoteNotes ?? "");
                  setShowQuoteDialog(true);
                }}>
                  <DollarSign className="w-3.5 h-3.5 mr-1.5" />
                  {request.status === "QUOTED" ? "Revise quote" : "Send quote"}
                </Button>
              )}
              {canStart && (
                <Button className="w-full justify-start" size="sm" onClick={handleStart} disabled={startMut.isPending}>
                  {startMut.isPending ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 mr-1.5" />}
                  Start fulfilling
                </Button>
              )}
              {canComplete && (
                <Button className="w-full justify-start" size="sm" onClick={() => setShowCompleteDialog(true)}>
                  <Check className="w-3.5 h-3.5 mr-1.5" />
                  Mark completed
                </Button>
              )}
              {canCancel && (
                <Button className="w-full justify-start text-danger border-danger/50 hover:bg-danger/10 hover:text-danger" size="sm" variant="outline" onClick={() => setShowCancelDialog(true)}>
                  <X className="w-3.5 h-3.5 mr-1.5" />
                  Cancel {request.heldAmount ? "+ refund" : ""}
                </Button>
              )}
              {!canQuote && !canStart && !canComplete && !canCancel && (
                <div className="text-[11px] text-muted-foreground italic py-2">No actions available.</div>
              )}
            </CardContent>
          </Card>

          <Card className="bg-card/50 backdrop-blur-sm border-border/50">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 mb-3">
                <CategoryIcon className="w-4 h-4 text-primary" />
                <div className="text-xs uppercase tracking-[0.1em] text-muted-foreground font-semibold">Request details</div>
              </div>
              <div className="space-y-2 text-xs">
                <DetailRow label="User" value={`${request.userName || request.userEmail}`} />
                <DetailRow label="Submitted" value={format(new Date(request.createdAt), "MMM d, yyyy 'at' HH:mm")} />
                {request.estimatedBudget && <DetailRow label="Budget est." value={`${request.estimatedBudget} USDT`} />}
                {request.quotedAmount && <DetailRow label="Quote" value={`${request.quotedAmount} USDT`} />}
                {request.heldAmount && <DetailRow label="Funds held" value={`${request.heldAmount} USDT`} />}
              </div>

              <div className="mt-4 pt-3 border-t border-border/40">
                <AdminDetailsList category={request.category} details={request.details} />
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Quote dialog */}
      <Dialog open={showQuoteDialog} onOpenChange={setShowQuoteDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Send quote</DialogTitle>
            <DialogDescription>
              Propose an amount in USDT. User will be prompted to accept, which holds the funds from their balance.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2 space-y-4">
            <div>
              <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">Amount (USDT)</label>
              <Input value={quoteAmount} onChange={(e) => setQuoteAmount(e.target.value)} placeholder="0.00" className="font-mono" inputMode="decimal" autoFocus />
            </div>
            <div>
              <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">Notes for user (optional)</label>
              <Textarea value={quoteNotes} onChange={(e) => setQuoteNotes(e.target.value)} placeholder="e.g. Includes delivery, gift wrapping, and card. Excludes optional add-ons." rows={3} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowQuoteDialog(false)}>Cancel</Button>
            <Button onClick={handleQuote} disabled={quoteMut.isPending || !quoteAmount}>
              {quoteMut.isPending && <Loader2 className="w-4 h-4 animate-spin mr-1.5" />}
              Send quote
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Complete dialog */}
      <Dialog open={showCompleteDialog} onOpenChange={setShowCompleteDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mark as completed</DialogTitle>
            <DialogDescription>
              This closes the request. {request.heldAmount ? "Held funds settle to the Vorta reserve." : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">Note (optional)</label>
            <Textarea value={completeNote} onChange={(e) => setCompleteNote(e.target.value)} rows={3} placeholder="e.g. Gift delivered on Feb 14. Confirmation photo attached earlier." />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowCompleteDialog(false)}>Cancel</Button>
            <Button onClick={handleComplete} disabled={completeMut.isPending}>
              {completeMut.isPending && <Loader2 className="w-4 h-4 animate-spin mr-1.5" />}
              Confirm completion
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancel dialog */}
      <Dialog open={showCancelDialog} onOpenChange={setShowCancelDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel request{request.heldAmount ? " and refund" : ""}</DialogTitle>
            <DialogDescription>
              {request.heldAmount
                ? `${request.heldAmount} USDT will be credited back to the user's balance. This action is audit-logged.`
                : "This action is audit-logged."}
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">Reason (required)</label>
            <Textarea value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} rows={3} placeholder="Explain why. This message is sent to the user." autoFocus />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowCancelDialog(false)}>Cancel</Button>
            <Button onClick={handleCancel} disabled={cancelMut.isPending || !cancelReason.trim()} className="bg-danger hover:bg-danger/90 text-danger-foreground">
              {cancelMut.isPending && <Loader2 className="w-4 h-4 animate-spin mr-1.5" />}
              Confirm cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AdminDetailsList({ category, details }: { category: string; details: unknown }) {
  const [showRaw, setShowRaw] = useState(false);
  const rows = formatConciergeDetails(category, details);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground">Submission</div>
        <button
          type="button"
          onClick={() => setShowRaw((s) => !s)}
          className="inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.1em] text-muted-foreground hover:text-primary transition-colors"
        >
          <Code2 className="w-3 h-3" />
          {showRaw ? "Show formatted" : "Show raw JSON"}
          <ChevronDown className={cn("w-3 h-3 transition-transform", showRaw && "rotate-180")} />
        </button>
      </div>

      {showRaw ? (
        <pre className="text-[11px] font-mono text-foreground/85 bg-secondary/20 rounded p-2 overflow-x-auto whitespace-pre-wrap break-words">
{JSON.stringify(details, null, 2)}
        </pre>
      ) : rows.length === 0 ? (
        <div className="text-[11px] text-muted-foreground italic">No structured details recorded.</div>
      ) : (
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
      )}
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
    <div className={cn("flex gap-2", isAdmin ? "justify-end" : "justify-start")}>
      {isUser && (
        <div className="w-7 h-7 rounded-full bg-secondary/60 border border-border/50 flex items-center justify-center shrink-0">
          <User className="w-3.5 h-3.5 text-muted-foreground" />
        </div>
      )}
      <div className={cn(
        "max-w-[75%] rounded-2xl px-3 py-2 text-xs",
        isAdmin
          ? "bg-primary/15 border border-primary/30 text-foreground rounded-br-sm"
          : "bg-secondary/40 border border-border/40 text-foreground rounded-bl-sm",
      )}>
        <div className="whitespace-pre-wrap break-words">{message.body}</div>
        <div className="text-[10px] text-muted-foreground mt-1">
          {format(new Date(message.createdAt), "MMM d, HH:mm")}
        </div>
      </div>
      {isAdmin && (
        <div className="w-7 h-7 rounded-full bg-primary/20 border border-primary/40 flex items-center justify-center shrink-0">
          <Bot className="w-3.5 h-3.5 text-primary" />
        </div>
      )}
    </div>
  );
}

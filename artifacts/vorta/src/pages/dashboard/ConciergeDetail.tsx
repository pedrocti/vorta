import { useState, useRef, useEffect } from "react";
import { Link, useRoute } from "wouter";
import { format } from "date-fns";
import { motion } from "framer-motion";
import { CaretLeft, CheckCircle, X, ChatCircleText, PaperPlaneRight, CircleNotch, Info, Sparkle, User } from "@phosphor-icons/react";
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
import type { ConciergeMessage, ConciergeRequest } from "@workspace/api-client-react";
import { IconChip, surface } from "@/components/home/HomeParts";
import { SERVICES, StatusPill, RequestProgress, MiniProgress, nextLine, usd, type ServiceKey } from "@/components/concierge/ConciergeParts";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { formatConciergeDetails } from "@/lib/conciergeDetailsFormat";

export default function ConciergeDetail() {
  const [, params] = useRoute<{ id: string }>("/concierge/:id");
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
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const [justSent, setJustSent] = useState(() => new URLSearchParams(window.location.search).get("sent") === "1");
  const dismissSent = () => { setJustSent(false); window.history.replaceState(null, "", window.location.pathname); };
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
      onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Your message didn't send. Please try again."),
    });
  };

  const handleAccept = () => {
    acceptMut.mutate({ id }, {
      onSuccess: () => {
        toast.success("Accepted. We're starting on it now.");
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
      <div className="max-w-5xl mx-auto space-y-5 page-enter">
        <Skeleton className="h-14 rounded-2xl" />
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5">
          <Skeleton className="h-[440px] rounded-[22px]" />
          <Skeleton className="h-[300px] rounded-[22px]" />
        </div>
      </div>
    );
  }

  const { request, messages } = data;
  const service = SERVICES[request.category as ServiceKey];
  const canReply = request.status !== "COMPLETED" && request.status !== "CANCELLED";
  const canAccept = request.status === "QUOTED";
  const canCancel = request.status === "NEW" || request.status === "CLARIFYING" || request.status === "QUOTED";
  const price = usd(request.quotedAmount);

  return (
    <div className="max-w-5xl mx-auto page-enter">
      <div className="flex items-start gap-3.5 mb-6">
        <Link href="/concierge" aria-label="Back to concierge"
          className="grid place-items-center w-10 h-10 -ml-1 rounded-full hover:bg-white/[0.05] text-foreground shrink-0">
          <CaretLeft size={22} />
        </Link>
        {service && <IconChip icon={service.icon} tone="plain" size={44} />}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-3">
            <h1 className="text-[20px] sm:text-[24px] font-bold tracking-[-0.03em] leading-tight">{request.title}</h1>
            <StatusPill status={request.status} />
          </div>
          <div className="text-[13px] text-muted-foreground mt-1">
            {service?.label ?? request.category} · sent {format(new Date(request.createdAt), "d MMM yyyy, HH:mm")}
          </div>
        </div>
      </div>

      {justSent && (
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
          className={cn(surface, "flex items-start gap-3.5 p-4 mb-5 ring-1 ring-success/30")} role="status">
          <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 400, damping: 18, delay: 0.1 }}
            className="grid place-items-center w-9 h-9 rounded-full bg-success/15 text-success shrink-0">
            <CheckCircle size={22} weight="fill" />
          </motion.span>
          <div className="flex-1">
            <div className="text-[15px] font-semibold">Request sent</div>
            <div className="text-[13px] text-muted-foreground mt-0.5">Our team usually replies within a few hours. Their reply and your price will show on this page.</div>
          </div>
          <button type="button" onClick={dismissSent} aria-label="Dismiss" className="text-muted-foreground hover:text-foreground"><X size={18} /></button>
        </motion.div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5">
        <div className="flex flex-col gap-5 min-w-0">
          <div className="lg:hidden"><NextSteps request={request} compact /></div>
          {canAccept && (
            <div className={cn(surface, "p-5 sm:p-6 ring-1 ring-primary/40")}>
              <div className="text-[12.5px] font-medium text-primary">Your price is ready</div>
              <div className="text-[34px] font-bold tracking-[-0.03em] mt-1 tabular-nums">{price}</div>
              {request.quoteNotes && <p className="text-[14px] text-foreground/85 mt-2 whitespace-pre-wrap">{request.quoteNotes}</p>}
              <p className="text-[12.5px] text-muted-foreground mt-3">
                Accepting holds {price} from your balance. If we can't complete it, you get the full amount back.
              </p>
              <div className="flex flex-col sm:flex-row gap-2.5 mt-5">
                <button type="button" onClick={() => setShowAcceptDialog(true)}
                  className="w-full sm:flex-1 h-12 rounded-full bg-primary text-primary-foreground text-[15px] font-semibold">Accept {price}</button>
                <button type="button" onClick={() => composerRef.current?.focus()}
                  className="h-12 px-5 rounded-full bg-white/[0.05] ring-1 ring-inset ring-white/[0.08] text-[14.5px] font-medium hover:bg-white/[0.08]">Ask a question</button>
              </div>
            </div>
          )}

          <div className={cn(surface, "flex flex-col min-h-[440px] lg:h-[calc(100vh-300px)] overflow-hidden")}>
            <div className="px-5 py-4 border-b border-white/[0.05] flex items-center gap-2.5">
              <ChatCircleText size={19} weight="duotone" className="text-primary" />
              <h2 className="text-[15px] font-semibold">Conversation with our team</h2>
            </div>
            <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center gap-2 py-10">
                  <ChatCircleText size={30} weight="duotone" className="text-muted-foreground" />
                  <div className="text-[13.5px] text-muted-foreground max-w-[260px]">Messages from our team will appear here. You can add details any time.</div>
                </div>
              ) : (
                messages.map((m) => <MessageBubble key={m.id} message={m} />)
              )}
            </div>
            {canReply ? (
              <div className="p-3 border-t border-white/[0.05] flex gap-2 items-end">
                <textarea ref={composerRef} value={messageBody} onChange={(e) => setMessageBody(e.target.value)} rows={1} aria-label="Message"
                  placeholder="Write a message"
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handlePost(); } }}
                  className="flex-1 max-h-32 rounded-[18px] bg-white/[0.04] ring-1 ring-inset ring-white/[0.08] focus:ring-2 focus:ring-primary outline-none px-4 py-3 text-[14.5px] resize-none placeholder:text-muted-foreground/70" />
                <button type="button" onClick={handlePost} disabled={!messageBody.trim() || postMut.isPending} aria-label="Send message"
                  className="grid place-items-center w-12 h-12 rounded-full bg-primary text-primary-foreground disabled:opacity-40 shrink-0">
                  {postMut.isPending ? <CircleNotch size={18} className="animate-spin" /> : <PaperPlaneRight size={18} weight="fill" />}
                </button>
              </div>
            ) : (
              <div className="p-4 border-t border-white/[0.05] text-center text-[13px] text-muted-foreground">
                This request is closed. <Link href="/concierge" className="text-primary hover:underline">Start a new one</Link>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-5">
          <div className="hidden lg:block"><NextSteps request={request} /></div>

          <div className={cn(surface, "p-5")}>
            <h2 className="text-[15px] font-semibold mb-3">What you asked for</h2>
            <div className="space-y-2 text-[13px] mb-4">
              {request.estimatedBudget && <DetailRow label="Your budget" value={usd(request.estimatedBudget)} />}
              {request.quotedAmount && <DetailRow label="Price" value={price} />}
              {request.heldAmount && <DetailRow label="Held from balance" value={usd(request.heldAmount)} />}
              {request.completedAt && <DetailRow label="Completed" value={format(new Date(request.completedAt), "d MMM yyyy")} />}
            </div>
            <div className="pt-4 border-t border-white/[0.05]">
              <DetailsList category={request.category} details={request.details} />
            </div>
          </div>

          {canCancel && (
            <button type="button" onClick={() => setShowCancelDialog(true)}
              className="h-11 rounded-full text-[14px] font-medium text-danger ring-1 ring-inset ring-danger/30 hover:bg-danger/10">
              Cancel this request
            </button>
          )}
        </div>
      </div>

      <Dialog open={showAcceptDialog} onOpenChange={setShowAcceptDialog}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-[420px] rounded-3xl">
          <DialogHeader>
            <DialogTitle className="text-left">Accept {price}?</DialogTitle>
            <DialogDescription className="text-left">
              {price} will be held from your balance while we arrange it. If we can't complete it, the full amount comes back to you.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setShowAcceptDialog(false)}>Not yet</Button>
            <Button onClick={handleAccept} disabled={acceptMut.isPending}>
              {acceptMut.isPending && <CircleNotch size={16} className="animate-spin mr-1.5" />}
              Yes, accept
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showCancelDialog} onOpenChange={setShowCancelDialog}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-[420px] rounded-3xl">
          <DialogHeader>
            <DialogTitle className="text-left">Cancel this request?</DialogTitle>
            <DialogDescription className="text-left">It will close, and you can start a new one any time.</DialogDescription>
          </DialogHeader>
          <div className="py-1">
            <label className="text-[13px] text-muted-foreground mb-1.5 block">Reason (optional)</label>
            <Textarea value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} rows={3} placeholder="What changed? It helps us improve." />
          </div>
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setShowCancelDialog(false)}>Keep it open</Button>
            <Button onClick={handleCancel} disabled={cancelMut.isPending} className="bg-danger hover:bg-danger/90 text-danger-foreground">
              {cancelMut.isPending && <CircleNotch size={16} className="animate-spin mr-1.5" />}
              Cancel request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function NextSteps({ request, compact }: { request: ConciergeRequest; compact?: boolean }) {
  const [open, setOpen] = useState(!compact);
  return (
    <div className={cn(surface, "p-5")}>
      <button type="button" onClick={() => compact && setOpen(!open)} aria-expanded={open}
        className={cn("w-full text-left", !compact && "cursor-default")}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[15px] font-semibold">What happens next</h2>
          {compact && <span className="text-[12.5px] text-primary">{open ? "Hide steps" : "Show steps"}</span>}
        </div>
        <p className="text-[13px] text-muted-foreground mt-1">{nextLine(request.status, request.quotedAmount)}</p>
      </button>
      {compact && !open && request.status !== "CANCELLED" && <div className="mt-3"><MiniProgress status={request.status} /></div>}
      {open && (
        <div className="mt-4">
          {request.status === "CANCELLED" ? (
            <div className="rounded-[16px] bg-danger/10 text-danger text-[13px] px-4 py-3">
              Cancelled {request.cancelledAt ? format(new Date(request.cancelledAt), "d MMM yyyy") : ""}{request.cancellationReason ? `: ${request.cancellationReason}` : ""}
            </div>
          ) : (
            <RequestProgress status={request.status} />
          )}
        </div>
      )}
    </div>
  );
}

function DetailsList({ category, details }: { category: string; details: unknown }) {
  const rows = formatConciergeDetails(category, details);
  if (rows.length === 0) {
    return (
      <div className="text-[12.5px] text-muted-foreground">No details recorded.</div>
    );
  }
  return (
    <div className="space-y-2.5">
      {rows.map((r) => (
        <div key={r.label}>
          <div className="text-[12px] text-muted-foreground mb-0.5">{r.label}</div>
          <div className={r.multiline ? "text-[13.5px] text-foreground whitespace-pre-wrap leading-relaxed" : "text-[13.5px] text-foreground"}>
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
  const time = format(new Date(message.createdAt), "d MMM, HH:mm");

  if (message.authorRole === "SYSTEM") {
    return (
      <div className="flex justify-center py-1">
        <div className="max-w-[90%] flex items-start gap-2 rounded-2xl bg-white/[0.04] px-3.5 py-2 text-[12.5px] text-muted-foreground">
          <Info size={14} className="shrink-0 mt-0.5" /> <span>{message.body} <span className="opacity-60 whitespace-nowrap">· {time}</span></span>
        </div>
      </div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }}
      className={cn("flex gap-2 items-end", isUser ? "justify-end" : "justify-start")}>
      {!isUser && (
        <span className="grid place-items-center w-8 h-8 rounded-full bg-primary/15 text-primary shrink-0" aria-hidden="true">
          <Sparkle size={15} weight="fill" />
        </span>
      )}
      <div className={cn("max-w-[78%] rounded-[20px] px-4 py-2.5 text-[14px] leading-relaxed",
        isUser ? "bg-primary/15 text-foreground rounded-br-md" : "bg-white/[0.05] text-foreground rounded-bl-md")}>
        {!isUser && <div className="text-[11.5px] font-semibold text-primary mb-0.5">Vorta team</div>}
        <div className="whitespace-pre-wrap break-words">{message.body}</div>
        <div className="text-[11px] text-muted-foreground mt-1">{time}</div>
      </div>
      {isUser && (
        <span className="grid place-items-center w-8 h-8 rounded-full bg-white/[0.06] text-muted-foreground shrink-0" aria-hidden="true">
          <User size={15} />
        </span>
      )}
    </motion.div>
  );
}

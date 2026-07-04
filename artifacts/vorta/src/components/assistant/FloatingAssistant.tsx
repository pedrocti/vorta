import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { Sparkles, X, Maximize2 } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetAssistantStatus,
  useGetAssistantSession,
  useCreateAssistantSession,
  getGetAssistantSessionQueryKey,
  getListAssistantSessionsQueryKey,
} from "@workspace/api-client-react";
import type { AssistantMessage } from "@workspace/api-client-react";
import { streamAssistantMessage, type StreamHandle } from "@/lib/assistant-client";
import { MessageBubble } from "./MessageBubble";
import { ChatInput } from "./ChatInput";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

const SESSION_KEY = "vorta_assistant_session_id";

interface TempMessage { id: string; role: "user" | "assistant"; content: string; streaming?: boolean }

export function FloatingAssistant() {
  const [location, setLocation] = useLocation();
  const queryClient = useQueryClient();

  // Hide entirely on /assistant — would be redundant
  if (location.startsWith("/assistant")) return null;

  return <FloatingAssistantInner setLocation={setLocation} queryClient={queryClient} />;
}

function FloatingAssistantInner({
  setLocation,
  queryClient,
}: {
  setLocation: (path: string) => void;
  queryClient: ReturnType<typeof useQueryClient>;
}) {
  const [open, setOpen] = useState(false);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    return sessionStorage.getItem(SESSION_KEY);
  });
  const [input, setInput] = useState("");
  const [optimistic, setOptimistic] = useState<TempMessage[]>([]);
  const [streamHandle, setStreamHandle] = useState<StreamHandle | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const { data: status } = useGetAssistantStatus();
  const { data: currentSession } = useGetAssistantSession(
    currentSessionId ?? "",
    { query: { enabled: !!currentSessionId && open, queryKey: getGetAssistantSessionQueryKey(currentSessionId ?? "") } },
  );
  const createSession = useCreateAssistantSession();

  const isAvailable = status?.available !== false;
  const streaming = streamHandle !== null;

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  // Persist session id
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (currentSessionId) sessionStorage.setItem(SESSION_KEY, currentSessionId);
  }, [currentSessionId]);

  // Auto-scroll on new messages
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [currentSession?.messages, optimistic, open]);

  const handleSend = async () => {
    const content = input.trim();
    if (!content || streaming || !isAvailable) return;

    let sessionId = currentSessionId;
    if (!sessionId) {
      try {
        const created = await createSession.mutateAsync({ data: { topic: null } });
        sessionId = created.id;
        setCurrentSessionId(sessionId);
        queryClient.invalidateQueries({ queryKey: getListAssistantSessionsQueryKey() });
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to start chat");
        return;
      }
    }

    const userMsg: TempMessage = { id: `tmp-u-${Date.now()}`, role: "user", content };
    const assistantMsg: TempMessage = { id: `tmp-a-${Date.now()}`, role: "assistant", content: "", streaming: true };
    setOptimistic((prev) => [...prev, userMsg, assistantMsg]);
    setInput("");

    const handle = streamAssistantMessage(sessionId, content, {
      onText: (delta) => {
        setOptimistic((prev) => prev.map((m) =>
          m.id === assistantMsg.id ? { ...m, content: m.content + delta } : m));
      },
      onDone: () => {
        setOptimistic((prev) => prev.map((m) =>
          m.id === assistantMsg.id ? { ...m, streaming: false } : m));
      },
      onError: (message) => {
        setOptimistic((prev) => prev.map((m) =>
          m.id === assistantMsg.id ? { ...m, content: `Error: ${message}`, streaming: false } : m));
        toast.error(message);
      },
    });

    setStreamHandle(handle);
    await handle.promise;
    setStreamHandle(null);

    queryClient.invalidateQueries({ queryKey: getGetAssistantSessionQueryKey(sessionId) });
    queryClient.invalidateQueries({ queryKey: getListAssistantSessionsQueryKey() });
    setTimeout(() => setOptimistic([]), 300);
  };

  const handleStop = () => {
    if (streamHandle) {
      streamHandle.abort();
      setStreamHandle(null);
      setOptimistic((prev) => prev.map((m) => m.streaming ? { ...m, streaming: false } : m));
    }
  };

  const handleOpenFullPage = () => {
    setOpen(false);
    if (streaming) {
      streamHandle?.abort();
      setStreamHandle(null);
    }
    setLocation("/assistant");
  };

  const displayed: (AssistantMessage | TempMessage)[] = optimistic.length > 0
    ? optimistic
    : (currentSession?.messages ?? []);

  return (
    <>
      {/* FAB — desktop only */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? "Close assistant" : "Open assistant"}
        aria-expanded={open}
        className="hidden md:flex fixed z-40 right-6 bottom-6 w-12 h-12 rounded-full shadow-lg bg-primary text-primary-foreground items-center justify-center transition-transform hover:scale-105 active:scale-95"
      >
        {open ? <X className="w-5 h-5" strokeWidth={2.25} /> : <Sparkles className="w-5 h-5" strokeWidth={2.25} />}
      </button>

      <AnimatePresence>
        {open && (
          <>
            {/* Backdrop, click-to-close */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              onClick={() => setOpen(false)}
              className="hidden md:block fixed inset-0 z-30 bg-background/30 backdrop-blur-[2px]"
            />

            {/* Panel */}
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.98 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
              className="hidden md:flex fixed z-40 right-6 bottom-24 w-[400px] h-[600px] max-h-[80vh] bg-card border border-border/60 rounded-2xl shadow-2xl flex-col overflow-hidden"
            >
              {/* Header */}
              <div className="flex items-center justify-between px-4 py-3 border-b border-border/50 shrink-0">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-primary" />
                  <div>
                    <div className="text-sm font-semibold tracking-tight">Vorta Assistant</div>
                    <div className="text-[10px] text-muted-foreground uppercase tracking-[0.1em]">
                      Guide · not financial advice
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={handleOpenFullPage}
                    aria-label="Open full page"
                    title="Open full page"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => setOpen(false)}
                    aria-label="Close"
                  >
                    <X className="w-4 h-4" />
                  </Button>
                </div>
              </div>

              {/* Messages */}
              <div ref={scrollRef} className="flex-1 overflow-y-auto px-3 py-4 space-y-3">
                {displayed.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-center px-4">
                    <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center mb-3">
                      <Sparkles className="w-4 h-4 text-primary" />
                    </div>
                    <h3 className="text-sm font-semibold mb-1">Ask me anything</h3>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Deposits, KYC, 2FA, P2P buying, spotting scams — I'm here to help.
                    </p>
                    {!isAvailable && (
                      <p className="text-[11px] text-warning mt-3">Temporarily unavailable.</p>
                    )}
                  </div>
                ) : (
                  displayed.map((m) => (
                    <MessageBubble
                      key={m.id}
                      role={m.role}
                      content={m.content}
                      streaming={"streaming" in m && m.streaming}
                    />
                  ))
                )}
              </div>

              {/* Input */}
              <div className="border-t border-border/50 px-3 py-3 shrink-0">
                <ChatInput
                  value={input}
                  onChange={setInput}
                  onSend={handleSend}
                  onStop={handleStop}
                  streaming={streaming}
                  disabled={!isAvailable}
                  disabledReason={!isAvailable ? "Temporarily unavailable" : undefined}
                />
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}

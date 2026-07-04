import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { Sparkles, AlertCircle, Eraser, PanelLeft } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetAssistantStatus,
  useListAssistantSessions,
  useCreateAssistantSession,
  useGetAssistantSession,
  useDeleteAssistantSession,
  getListAssistantSessionsQueryKey,
  getGetAssistantSessionQueryKey,
  useGetMe,
} from "@workspace/api-client-react";
import type { AssistantMessage } from "@workspace/api-client-react";
import { streamAssistantMessage, type StreamHandle } from "@/lib/assistant-client";
import { MessageBubble } from "@/components/assistant/MessageBubble";
import { ChatInput } from "@/components/assistant/ChatInput";
import { SessionsList } from "@/components/assistant/SessionsList";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const SESSION_KEY = "vorta_assistant_session_id";

interface TempMessage { id: string; role: "user" | "assistant"; content: string; streaming?: boolean }

export default function Assistant() {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { data: user } = useGetMe();

  // Read topic + clean URL once
  const [topicParam, setTopicParam] = useState<string | null>(null);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    const t = url.searchParams.get("topic");
    if (t) {
      setTopicParam(t);
      url.searchParams.delete("topic");
      window.history.replaceState({}, "", url.pathname + url.search);
    }
  }, []);

  // Current session id (sessionStorage-backed)
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    return sessionStorage.getItem(SESSION_KEY);
  });

  // UI state
  const [input, setInput] = useState("");
  const [optimistic, setOptimistic] = useState<TempMessage[]>([]);
  const [streamHandle, setStreamHandle] = useState<StreamHandle | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Queries
  const { data: status } = useGetAssistantStatus();
  const { data: sessions, isLoading: sessionsLoading } = useListAssistantSessions();
  const { data: currentSession, isLoading: sessionLoading } = useGetAssistantSession(
    currentSessionId ?? "",
    { query: { enabled: !!currentSessionId, queryKey: getGetAssistantSessionQueryKey(currentSessionId ?? "") } },
  );

  // Mutations
  const createSession = useCreateAssistantSession();
  const deleteSession = useDeleteAssistantSession();

  const isAvailable = status?.available !== false;
  const isAdmin = user?.role === "ADMIN" || user?.role === "SUPER_ADMIN";
  const streaming = streamHandle !== null;

  // Persist session id changes to sessionStorage
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (currentSessionId) sessionStorage.setItem(SESSION_KEY, currentSessionId);
    else sessionStorage.removeItem(SESSION_KEY);
  }, [currentSessionId]);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [currentSession?.messages, optimistic]);

  // Handle topic deep-link: create a fresh session with that topic
  useEffect(() => {
    if (!topicParam) return;
    if (createSession.isPending) return;
    const consumed = topicParam;
    setTopicParam(null);
    createSession.mutate(
      { data: { topic: consumed } },
      {
        onSuccess: (s) => {
          setCurrentSessionId(s.id);
          queryClient.invalidateQueries({ queryKey: getListAssistantSessionsQueryKey() });
        },
        onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Failed to start chat"),
      },
    );
  }, [topicParam, createSession, queryClient]);

  // If sessionStorage points to a session that no longer exists, clear it
  useEffect(() => {
    if (currentSessionId && !sessionLoading && !currentSession) {
      setCurrentSessionId(null);
    }
  }, [currentSessionId, currentSession, sessionLoading]);

  // ============= Actions =============

  const handleNewChat = () => {
    if (streaming) {
      streamHandle?.abort();
      setStreamHandle(null);
    }
    createSession.mutate(
      { data: { topic: null } },
      {
        onSuccess: (s) => {
          setCurrentSessionId(s.id);
          setOptimistic([]);
          setInput("");
          setSidebarOpen(false);
          queryClient.invalidateQueries({ queryKey: getListAssistantSessionsQueryKey() });
        },
        onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Failed to start chat"),
      },
    );
  };

  const handleSelectSession = (id: string) => {
    if (streaming) {
      streamHandle?.abort();
      setStreamHandle(null);
    }
    setCurrentSessionId(id);
    setOptimistic([]);
    setInput("");
    setSidebarOpen(false);
  };

  const handleDeleteSession = (id: string) => {
    setDeletingId(id);
    deleteSession.mutate(
      { id },
      {
        onSuccess: () => {
          if (id === currentSessionId) {
            if (streaming) streamHandle?.abort();
            setStreamHandle(null);
            setCurrentSessionId(null);
            setOptimistic([]);
          }
          queryClient.invalidateQueries({ queryKey: getListAssistantSessionsQueryKey() });
          setDeletingId(null);
        },
        onError: (err: unknown) => {
          toast.error(err instanceof Error ? err.message : "Failed to delete");
          setDeletingId(null);
        },
      },
    );
  };

  const handleClearChat = () => {
    if (!currentSessionId) return;
    handleDeleteSession(currentSessionId);
  };

  const handleSend = async () => {
    const content = input.trim();
    if (!content || streaming || !isAvailable) return;

    // Ensure a session exists; if not, create one synchronously first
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
        setOptimistic((prev) =>
          prev.map((m) => m.id === assistantMsg.id ? { ...m, content: m.content + delta } : m),
        );
      },
      onDone: () => {
        // Mark optimistic assistant message as no longer streaming; will be replaced on refetch
        setOptimistic((prev) =>
          prev.map((m) => m.id === assistantMsg.id ? { ...m, streaming: false } : m),
        );
      },
      onError: (message) => {
        setOptimistic((prev) =>
          prev.map((m) => m.id === assistantMsg.id ? { ...m, content: `Error: ${message}`, streaming: false } : m),
        );
        toast.error(message);
      },
    });

    setStreamHandle(handle);
    await handle.promise;
    setStreamHandle(null);

    // Refetch session + sessions list to merge server state with our optimistic view
    queryClient.invalidateQueries({ queryKey: getGetAssistantSessionQueryKey(sessionId) });
    queryClient.invalidateQueries({ queryKey: getListAssistantSessionsQueryKey() });
    // Clear optimistic once server state has loaded
    setTimeout(() => setOptimistic([]), 300);
  };

  const handleStop = () => {
    if (streamHandle) {
      streamHandle.abort();
      setStreamHandle(null);
      setOptimistic((prev) =>
        prev.map((m) => m.streaming ? { ...m, streaming: false } : m),
      );
    }
  };

  // ============= Render =============

  const displayedMessages: (AssistantMessage | TempMessage)[] = optimistic.length > 0
    ? optimistic
    : (currentSession?.messages ?? []);

  return (
    <div className="page-enter h-[calc(100vh-7rem)] md:h-[calc(100vh-4rem)] flex">
      {/* Sidebar */}
      <aside className={cn(
        "border-r border-border/50 bg-card/30 backdrop-blur-sm flex-shrink-0 transition-all",
        "md:w-64 md:relative md:translate-x-0",
        sidebarOpen
          ? "fixed inset-y-0 left-0 w-64 z-50 translate-x-0"
          : "fixed inset-y-0 left-0 w-64 z-50 -translate-x-full md:translate-x-0",
      )}>
        <SessionsList
          sessions={sessions}
          currentSessionId={currentSessionId}
          isLoading={sessionsLoading}
          onNew={handleNewChat}
          onSelect={handleSelectSession}
          onDelete={handleDeleteSession}
          creating={createSession.isPending}
          deletingId={deletingId}
        />
      </aside>

      {/* Backdrop on mobile when sidebar open */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-background/60 backdrop-blur-sm md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main chat panel */}
      <main className="flex-1 flex flex-col min-w-0">
        <div className="border-b border-border/50 px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Button variant="ghost" size="icon" className="md:hidden h-8 w-8" onClick={() => setSidebarOpen(true)}>
              <PanelLeft className="w-4 h-4" />
            </Button>
            <Sparkles className="w-4 h-4 text-primary shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-semibold tracking-tight truncate">
                {currentSession?.title || "Vorta Assistant"}
              </div>
              <div className="text-[10px] text-muted-foreground uppercase tracking-[0.1em]">
                Guide · not financial advice
              </div>
            </div>
          </div>
          {currentSessionId && (
            <Button variant="ghost" size="sm" onClick={handleClearChat} className="text-muted-foreground hover:text-foreground gap-1.5">
              <Eraser className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Clear chat</span>
            </Button>
          )}
        </div>

        {!isAvailable && isAdmin && (
          <div className="mx-4 mt-3 flex items-start gap-2 rounded-lg border border-warning/30 bg-warning/5 p-3 text-xs">
            <AlertCircle className="w-3.5 h-3.5 text-warning shrink-0 mt-0.5" />
            <div className="flex-1">
              <div className="font-medium text-foreground">Assistant not configured</div>
              <div className="text-muted-foreground mt-0.5">
                {status?.reason ?? "Set ANTHROPIC_API_KEY in your environment to enable the assistant."}
              </div>
            </div>
          </div>
        )}

        <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-6 space-y-4">
          {sessionLoading && currentSessionId ? (
            <div className="space-y-3">
              <Skeleton className="h-16 w-3/4 rounded-2xl" />
              <Skeleton className="h-12 w-1/2 ml-auto rounded-2xl" />
            </div>
          ) : displayedMessages.length === 0 ? (
            <EmptyState isAvailable={isAvailable} />
          ) : (
            displayedMessages.map((m) => (
              <MessageBubble
                key={m.id}
                role={m.role}
                content={m.content}
                streaming={"streaming" in m && m.streaming}
              />
            ))
          )}
        </div>

        <div className="border-t border-border/50 px-4 py-3 bg-card/30 backdrop-blur-sm">
          <ChatInput
            value={input}
            onChange={setInput}
            onSend={handleSend}
            onStop={handleStop}
            streaming={streaming}
            disabled={!isAvailable}
            disabledReason={!isAvailable ? "Assistant temporarily unavailable" : undefined}
          />
        </div>
      </main>
    </div>
  );
}

function EmptyState({ isAvailable }: { isAvailable: boolean }) {
  return (
    <div className="flex flex-col items-center justify-center h-full text-center max-w-md mx-auto">
      <div className="w-12 h-12 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center mb-4">
        <Sparkles className="w-5 h-5 text-primary" />
      </div>
      <h2 className="text-base font-semibold tracking-tight mb-1.5">
        Hi, I'm the Vorta Assistant
      </h2>
      <p className="text-sm text-muted-foreground leading-relaxed">
        Ask me about deposits, KYC, 2FA, how to buy USDT on a P2P exchange, or how to spot a scam.
        I'm a guide — for account-specific issues, please contact support.
      </p>
      {!isAvailable && (
        <p className="text-xs text-warning mt-4">
          The assistant is temporarily unavailable.
        </p>
      )}
    </div>
  );
}

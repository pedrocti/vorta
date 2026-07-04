import { MessageSquarePlus, Trash2, Loader2 } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { AssistantSession } from "@workspace/api-client-react";

interface SessionsListProps {
  sessions: AssistantSession[] | undefined;
  currentSessionId: string | null;
  isLoading: boolean;
  onNew: () => void;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  creating?: boolean;
  deletingId?: string | null;
}

export function SessionsList({
  sessions, currentSessionId, isLoading, onNew, onSelect, onDelete, creating, deletingId,
}: SessionsListProps) {
  return (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-border/50">
        <Button onClick={onNew} disabled={creating} className="w-full justify-start gap-2" variant="outline" size="sm">
          {creating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MessageSquarePlus className="w-3.5 h-3.5" />}
          New chat
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {isLoading ? (
          <>
            {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-12 w-full rounded-lg" />)}
          </>
        ) : !sessions || sessions.length === 0 ? (
          <div className="text-xs text-muted-foreground/70 text-center px-3 py-6">
            No past chats yet. Start a new one above.
          </div>
        ) : (
          sessions.map((s) => {
            const isCurrent = s.id === currentSessionId;
            const isDeleting = deletingId === s.id;
            return (
              <div
                key={s.id}
                className={cn(
                  "group relative rounded-lg border transition-all cursor-pointer",
                  isCurrent
                    ? "border-primary/40 bg-primary/5"
                    : "border-transparent hover:border-border/50 hover:bg-secondary/30",
                )}
                onClick={() => !isDeleting && onSelect(s.id)}
              >
                <div className="p-2.5 pr-9">
                  <div className="text-xs font-medium text-foreground truncate">
                    {s.title || (s.topic ? `Topic: ${s.topic}` : "New conversation")}
                  </div>
                  <div className="text-[10px] text-muted-foreground mt-0.5">
                    {formatDistanceToNow(new Date(s.updatedAt), { addSuffix: true })}
                  </div>
                </div>
                <button
                  onClick={(e) => { e.stopPropagation(); onDelete(s.id); }}
                  disabled={isDeleting}
                  className={cn(
                    "absolute top-2 right-2 w-6 h-6 rounded flex items-center justify-center text-muted-foreground/60",
                    "opacity-0 group-hover:opacity-100 hover:bg-danger/10 hover:text-danger transition-all",
                    isDeleting && "opacity-100",
                  )}
                  aria-label="Delete chat"
                >
                  {isDeleting ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

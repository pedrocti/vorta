import { Sparkles, User } from "lucide-react";
import { cn } from "@/lib/utils";

interface MessageBubbleProps {
  role: "user" | "assistant";
  content: string;
  streaming?: boolean;
}

export function MessageBubble({ role, content, streaming }: MessageBubbleProps) {
  const isUser = role === "user";
  return (
    <div className={cn("flex gap-3", isUser && "flex-row-reverse")}>
      <div
        className={cn(
          "w-7 h-7 rounded-full flex items-center justify-center shrink-0 border",
          isUser
            ? "bg-secondary/50 border-border/50 text-foreground"
            : "bg-primary/10 border-primary/20 text-primary",
        )}
      >
        {isUser ? <User className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}
      </div>
      <div
        className={cn(
          "rounded-2xl px-4 py-2.5 max-w-[85%] text-sm leading-relaxed whitespace-pre-wrap break-words",
          isUser
            ? "bg-primary/10 text-foreground border border-primary/20"
            : "bg-secondary/30 text-foreground border border-border/50",
        )}
      >
        {content || (streaming ? <span className="text-muted-foreground italic">thinking…</span> : null)}
        {streaming && content && (
          <span className="inline-block w-1.5 h-3.5 ml-0.5 bg-primary/60 align-middle animate-pulse" />
        )}
      </div>
    </div>
  );
}

import { useRef, useEffect, type KeyboardEvent } from "react";
import { Send, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ChatInputProps {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  onStop: () => void;
  streaming: boolean;
  disabled?: boolean;
  disabledReason?: string;
}

export function ChatInput({
  value, onChange, onSend, onStop, streaming, disabled, disabledReason,
}: ChatInputProps) {
  const ref = useRef<HTMLTextAreaElement>(null);

  // Auto-resize textarea up to a max height
  useEffect(() => {
    if (!ref.current) return;
    ref.current.style.height = "auto";
    ref.current.style.height = `${Math.min(ref.current.scrollHeight, 160)}px`;
  }, [value]);

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (value.trim() && !streaming && !disabled) onSend();
    }
  };

  return (
    <div className="relative">
      <div className={cn(
        "flex items-end gap-2 rounded-2xl border bg-card/50 backdrop-blur-sm p-2 transition-all",
        disabled ? "border-border/40 opacity-70" : "border-border/60 focus-within:border-primary/40",
      )}>
        <textarea
          ref={ref}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={disabled ? (disabledReason ?? "Assistant unavailable") : "Ask anything about deposits, KYC, scams, or how Vorta works…"}
          disabled={disabled || streaming}
          rows={1}
          className="flex-1 resize-none bg-transparent border-0 outline-none px-2 py-1.5 text-sm placeholder:text-muted-foreground/60 disabled:cursor-not-allowed"
          style={{ maxHeight: 160 }}
        />
        {streaming ? (
          <Button onClick={onStop} size="icon" variant="ghost" className="shrink-0 h-9 w-9 text-muted-foreground hover:text-foreground">
            <Square className="w-3.5 h-3.5 fill-current" />
          </Button>
        ) : (
          <Button
            onClick={onSend}
            disabled={!value.trim() || disabled}
            size="icon"
            className="shrink-0 h-9 w-9"
          >
            <Send className="w-3.5 h-3.5" />
          </Button>
        )}
      </div>
      <div className="text-[10px] text-muted-foreground/70 mt-1.5 text-center">
        Press Enter to send · Shift+Enter for new line
      </div>
    </div>
  );
}

import { format } from "date-fns";
import {
  UserCircle, ArrowLineDown, ArrowLineUp, PaperPlaneTilt, PiggyBank, CreditCard, IdentificationCard, Question,
  type Icon,
} from "@phosphor-icons/react";
import type { SupportMessage } from "@workspace/api-client-react";
import { cn } from "@/lib/utils";

export const CATEGORIES: { key: string; label: string; icon: Icon }[] = [
  { key: "DEPOSIT", label: "Deposits", icon: ArrowLineDown },
  { key: "WITHDRAWAL", label: "Withdrawals", icon: ArrowLineUp },
  { key: "TRANSFER", label: "Transfers", icon: PaperPlaneTilt },
  { key: "SAVINGS", label: "HiveSave", icon: PiggyBank },
  { key: "CARD", label: "Card", icon: CreditCard },
  { key: "KYC", label: "Verification", icon: IdentificationCard },
  { key: "ACCOUNT", label: "Account & login", icon: UserCircle },
  { key: "OTHER", label: "Something else", icon: Question },
];

export const STATUS: Record<string, { label: string; tone: string }> = {
  OPEN: { label: "Waiting for support", tone: "bg-primary/14 text-primary" },
  PENDING_USER: { label: "Support replied", tone: "bg-success/14 text-success" },
  RESOLVED: { label: "Resolved", tone: "bg-white/[0.07] text-foreground/80" },
  CLOSED: { label: "Closed", tone: "bg-white/[0.05] text-muted-foreground" },
};

export function StatusPill({ status, className }: { status: string; className?: string }) {
  const s = STATUS[status] ?? { label: status, tone: "bg-white/[0.07] text-foreground/80" };
  return <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold whitespace-nowrap", s.tone, className)}>{s.label}</span>;
}

// A chat-style thread. `mine` is the side shown on the right ("USER" for customers, "ADMIN" for admins).
export function Thread({ messages, mine }: { messages: SupportMessage[]; mine: "USER" | "ADMIN" }) {
  return (
    <div className="flex flex-col gap-4">
      {messages.map((m) => {
        if (m.authorRole === "SYSTEM") {
          return <div key={m.id} className="text-center text-[12px] text-muted-foreground">{m.body} · {format(new Date(m.createdAt), "d MMM, HH:mm")}</div>;
        }
        const right = m.authorRole === mine;
        return (
          <div key={m.id} className={cn("flex flex-col max-w-[85%]", right ? "self-end items-end" : "self-start items-start")}>
            <div className={cn(
              "rounded-[20px] px-4 py-3 text-[14px] leading-relaxed whitespace-pre-wrap break-words",
              right ? "bg-primary/14 ring-1 ring-inset ring-primary/25 rounded-br-md" : "bg-[hsl(220_9%_15%)] ring-1 ring-inset ring-white/[0.06] rounded-bl-md",
            )}>{m.body}</div>
            <div className="mt-1.5 px-1 text-[11.5px] text-muted-foreground">{m.authorName} · {format(new Date(m.createdAt), "d MMM, HH:mm")}</div>
          </div>
        );
      })}
    </div>
  );
}

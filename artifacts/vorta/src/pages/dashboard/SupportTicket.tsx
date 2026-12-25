import { useState } from "react";
import { Link, useParams } from "wouter";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, PaperPlaneRight, CircleNotch } from "@phosphor-icons/react";
import {
  useGetMySupportTicket, useReplyToMySupportTicket, useCloseMySupportTicket,
  getGetMySupportTicketQueryKey, getListMySupportTicketsQueryKey,
} from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { surface } from "@/components/home/HomeParts";
import { StatusPill, Thread } from "@/components/support/SupportParts";
import { cn } from "@/lib/utils";

const errorText = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);

export default function SupportTicket() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const { data: t, isLoading } = useGetMySupportTicket(id!, { query: { queryKey: getGetMySupportTicketQueryKey(id!), refetchInterval: 20000 } });
  const replyMut = useReplyToMySupportTicket();
  const closeMut = useCloseMySupportTicket();
  const [body, setBody] = useState("");

  if (isLoading || !t) return <div className="mx-auto max-w-3xl space-y-6"><Skeleton className="h-8 w-56" /><Skeleton className="h-64 w-full rounded-[26px]" /></div>;
  const refresh = () => {
    qc.invalidateQueries({ queryKey: getGetMySupportTicketQueryKey(t.id) });
    qc.invalidateQueries({ queryKey: getListMySupportTicketsQueryKey() });
  };
  const closed = t.status === "CLOSED";

  return (
    <div className="page-enter mx-auto w-full max-w-3xl flex flex-col gap-6">
      <header className="grid grid-cols-[40px_1fr_40px] items-center">
        <Link href="/support" aria-label="Back to support" className="w-10 h-10 -ml-2 flex items-center justify-center hover:text-primary"><ArrowLeft size={24} /></Link>
        <div className="text-center min-w-0">
          <h1 className="text-[18px] font-semibold tracking-[-0.02em] truncate">{t.subject}</h1>
          <div className="mt-1 flex items-center justify-center gap-2 text-[12.5px] text-muted-foreground">
            <span>{t.reference} · {t.categoryLabel}</span><StatusPill status={t.status} />
          </div>
        </div>
        <span />
      </header>

      <section className={cn(surface, "p-5 sm:p-6")}>
        <Thread messages={t.messages} mine="USER" />
      </section>

      {closed ? (
        <div className={cn(surface, "p-5 text-center text-[13.5px] text-muted-foreground")}>
          This ticket is closed. <Link href="/support" className="text-primary font-medium">Open a new ticket</Link> if you still need help.
        </div>
      ) : (
        <section className={cn(surface, "p-4 sm:p-5 flex flex-col gap-3")}>
          <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={3} maxLength={5000} placeholder="Write a reply…"
            className="w-full rounded-2xl bg-[hsl(220_9%_13%)] ring-1 ring-inset ring-white/[0.07] px-4 py-3 text-[15px] placeholder:text-muted-foreground/70 focus:outline-none focus:ring-primary/60 resize-y" />
          <div className="flex items-center justify-between gap-3">
            <button type="button" className="text-[13.5px] text-muted-foreground hover:text-foreground" disabled={closeMut.isPending}
              onClick={() => closeMut.mutate({ id: t.id }, { onSuccess: () => { refresh(); toast.success("Ticket closed"); }, onError: (err) => toast.error(errorText(err, "Couldn't close it")) })}>
              {t.status === "RESOLVED" ? "All sorted, close ticket" : "Close ticket"}
            </button>
            <button type="button" disabled={!body.trim() || replyMut.isPending}
              onClick={() => replyMut.mutate({ id: t.id, data: { body: body.trim() } }, { onSuccess: () => { setBody(""); refresh(); }, onError: (err) => toast.error(errorText(err, "Couldn't send")) })}
              className="inline-flex items-center gap-2 rounded-full bg-[linear-gradient(135deg,#f8cd74,#eaa935)] px-5 py-2.5 text-[14.5px] font-semibold text-[#1d180d] disabled:opacity-50">
              {replyMut.isPending ? <CircleNotch size={16} className="animate-spin" /> : <PaperPlaneRight size={16} weight="fill" />} Send
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

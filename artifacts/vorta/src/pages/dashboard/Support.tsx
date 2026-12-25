import { useState } from "react";
import { Link, useLocation } from "wouter";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Lifebuoy, CaretRight, CircleNotch, EnvelopeSimple, Check, ChatsCircle } from "@phosphor-icons/react";
import { useListMySupportTickets, useCreateSupportTicket, getListMySupportTicketsQueryKey, useGetMe } from "@workspace/api-client-react";
import type { CreateSupportTicketRequestCategory } from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { surface, IconChip, SectionHeader } from "@/components/home/HomeParts";
import { CATEGORIES, StatusPill } from "@/components/support/SupportParts";
import { cn } from "@/lib/utils";
import { openLiveChat } from "@/lib/liveChat";

const errorText = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);
const inputCls = "w-full rounded-2xl bg-[hsl(220_9%_13%)] ring-1 ring-inset ring-white/[0.07] px-4 text-[15px] text-foreground placeholder:text-muted-foreground/70 focus:outline-none focus:ring-primary/60";

export default function Support() {
  const [, setLocation] = useLocation();
  const qc = useQueryClient();
  const { data: tickets, isLoading } = useListMySupportTickets({ query: { queryKey: getListMySupportTicketsQueryKey(), refetchInterval: 30000 } });
  const createMut = useCreateSupportTicket();
  const { data: me } = useGetMe();
  const [category, setCategory] = useState<string>("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");

  const ready = category && subject.trim().length >= 3 && message.trim().length >= 10;
  const submit = () => {
    if (!ready) {
      toast.error(!category ? "Choose what it's about" : subject.trim().length < 3 ? "Add a short subject" : "Describe the problem in a sentence or two");
      return;
    }
    createMut.mutate({ data: { category: category as CreateSupportTicketRequestCategory, subject: subject.trim(), message: message.trim() } }, {
      onSuccess: (t) => {
        qc.invalidateQueries({ queryKey: getListMySupportTicketsQueryKey() });
        toast.success(`Ticket ${t.reference} sent. We'll reply here and by email.`);
        setLocation(`/support/${t.id}`);
      },
      onError: (err) => toast.error(errorText(err, "Couldn't send the ticket")),
    });
  };

  return (
    <div className="page-enter mx-auto w-full max-w-[1160px] flex flex-col gap-8">
      <header className="grid grid-cols-[40px_1fr_40px] items-center">
        <Link href="/dashboard" aria-label="Back to home" className="w-10 h-10 -ml-2 flex items-center justify-center hover:text-primary"><ArrowLeft size={24} /></Link>
        <div className="text-center">
          <h1 className="text-[19px] font-semibold tracking-[-0.02em]">Support</h1>
          <p className="text-[13.5px] text-muted-foreground">Tell us what's wrong and our team will reply</p>
        </div>
        <span />
      </header>

      <div className="grid gap-y-8 lg:grid-cols-[minmax(0,1fr)_420px] lg:gap-x-12">
        <section className={cn(surface, "p-6 sm:p-7 flex flex-col gap-6")}>
          <div className="flex items-center gap-4">
            <IconChip icon={Lifebuoy} tone="gold" size={48} />
            <div>
              <h2 className="text-[17px] font-semibold">Open a support ticket</h2>
              <p className="text-[13px] text-muted-foreground mt-0.5">You'll get our reply here and by email.</p>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <span className="text-[13.5px] font-medium">What is it about?</span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {CATEGORIES.map((c) => (
                <button key={c.key} type="button" onClick={() => setCategory(c.key)}
                  className={cn("relative flex flex-col items-center gap-2 rounded-2xl px-2 py-3.5 text-[12.5px] font-medium ring-1 ring-inset transition-colors",
                    category === c.key ? "bg-primary/12 ring-primary/60 text-foreground" : "ring-white/[0.07] text-muted-foreground hover:text-foreground")}>
                  {category === c.key && <Check size={13} weight="bold" className="absolute top-2 right-2 text-primary" />}
                  <c.icon size={22} weight="duotone" className="text-primary" />
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <label className="flex flex-col gap-2">
            <span className="text-[13.5px] font-medium">Subject</span>
            <input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={120} placeholder="e.g. My deposit hasn't arrived" className={cn(inputCls, "h-12")} />
          </label>
          <label className="flex flex-col gap-2">
            <span className="text-[13.5px] font-medium">Details</span>
            <textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={5000} rows={6}
              placeholder="What happened, when, and any amounts or references that help us find it. Never share your password or 2FA codes."
              className={cn(inputCls, "py-3 resize-y min-h-[140px]")} />
          </label>
          <button type="button" onClick={submit} disabled={createMut.isPending}
            className="flex items-center justify-center gap-2 rounded-full bg-[linear-gradient(135deg,#f8cd74,#eaa935)] py-3.5 text-[15px] font-semibold text-[#1d180d] disabled:opacity-60">
            {createMut.isPending && <CircleNotch size={18} className="animate-spin" />} Send ticket
          </button>
        </section>

        <section className="min-w-0">
          <SectionHeader title="Your tickets" />
          {isLoading ? (
            <div className="space-y-3">{[0, 1].map((i) => <Skeleton key={i} className="h-20 w-full rounded-[26px]" />)}</div>
          ) : !tickets || tickets.length === 0 ? (
            <div className={cn(surface, "px-6 py-10 text-center")}>
              <div className="text-[14px] font-medium">No tickets yet</div>
              <div className="text-[12.5px] text-muted-foreground mt-1.5">When you open one, you can follow the conversation here.</div>
            </div>
          ) : (
            <div className={cn(surface, "divide-y divide-white/[0.05] overflow-hidden")}>
              {tickets.map((t) => (
                <Link key={t.id} href={`/support/${t.id}`} className="flex items-center gap-4 px-5 py-4 hover:bg-white/[0.02]">
                  <div className="min-w-0 flex-1">
                    <div className="text-[14.5px] font-medium truncate">{t.subject}</div>
                    <div className="text-[12px] text-muted-foreground mt-1 truncate">{t.reference} · {t.categoryLabel} · {formatDistanceToNow(new Date(t.lastMessageAt), { addSuffix: true })}</div>
                  </div>
                  <StatusPill status={t.status} />
                  <CaretRight size={16} className="text-muted-foreground shrink-0" />
                </Link>
              ))}
            </div>
          )}
          <button type="button" onClick={() => openLiveChat({ name: me ? `${me.firstName} ${me.lastName}`.trim() : undefined, email: me?.email })}
            className={cn(surface, "mt-4 w-full flex items-center gap-4 px-5 py-4 text-left hover:ring-white/[0.1]")}>
            <IconChip icon={ChatsCircle} tone="plain" size={42} />
            <span className="flex-1"><span className="block text-[14.5px] font-medium">Urgent? Chat now</span><span className="block text-[12.5px] text-muted-foreground">Talk to our team live.</span></span>
            <span className="w-2.5 h-2.5 rounded-full bg-success" aria-hidden="true" />
          </button>
          <a href="mailto:support@vortahive.com" className="mt-4 flex items-center gap-2 px-1 text-[13px] text-muted-foreground hover:text-foreground">
            <EnvelopeSimple size={16} /> Prefer email? support@vortahive.com
          </a>
        </section>
      </div>
    </div>
  );
}

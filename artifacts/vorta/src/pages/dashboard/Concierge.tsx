import { useState } from "react";
import { Link } from "wouter";
import { format } from "date-fns";
import { motion } from "framer-motion";
import { ChatCircleText, CurrencyDollar, Package, CaretRight, Tray } from "@phosphor-icons/react";
import { useListMyConciergeRequests, getListMyConciergeRequestsQueryKey } from "@workspace/api-client-react";
import type { ConciergeRequest } from "@workspace/api-client-react";
import { IconChip, surface } from "@/components/home/HomeParts";
import { StepHeader } from "@/components/deposit/DepositParts";
import { Skeleton } from "@/components/ui/skeleton";
import { SERVICES, StatusPill, MiniProgress, nextLine, usd, ServiceCard, type ServiceKey } from "@/components/concierge/ConciergeParts";
import { cn } from "@/lib/utils";

const HOW = [
  { icon: ChatCircleText, title: "Tell us", text: "Answer a few quick questions." },
  { icon: CurrencyDollar, title: "Approve the price", text: "One clear price. Pay nothing until you agree." },
  { icon: Package, title: "We handle it", text: "Track every step right here." },
];

const isOpen = (r: ConciergeRequest) => r.status !== "COMPLETED" && r.status !== "CANCELLED";

export default function Concierge() {
  const { data: requests, isLoading } = useListMyConciergeRequests({
    query: { queryKey: getListMyConciergeRequestsQueryKey(), refetchInterval: 30000 },
  });
  const [tab, setTab] = useState<"OPEN" | "CLOSED">("OPEN");
  const open = requests?.filter(isOpen) ?? [];
  const closed = requests?.filter((r) => !isOpen(r)) ?? [];
  const shown = tab === "OPEN" ? open : closed;
  const waiting = open.filter((r) => r.status === "QUOTED" || r.status === "CLARIFYING");

  return (
    <div className="max-w-3xl mx-auto page-enter">
      <StepHeader back="/dashboard" backLabel="Back to dashboard" title="Concierge"
        sub="Gifts, flights, tickets and bills, arranged by our team. You approve the price before anything is paid." />

      {waiting.length > 0 && (
        <Link href={`/concierge/${waiting[0]!.id}`}
          className={cn(surface, "flex items-center gap-3.5 p-4 mb-6 ring-1 ring-primary/40 hover:ring-primary/70 transition-colors")}>
          <span className="relative grid place-items-center">
            <span className="absolute inline-flex w-3 h-3 rounded-full bg-primary/60 animate-ping" />
            <span className="relative w-2.5 h-2.5 rounded-full bg-primary" />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-[14.5px] font-semibold">
              {waiting.length === 1 ? "One request needs you" : `${waiting.length} requests need you`}
            </span>
            <span className="block text-[13px] text-muted-foreground truncate">{nextLine(waiting[0]!.status, waiting[0]!.quotedAmount)}</span>
          </span>
          <CaretRight size={18} className="text-primary shrink-0" />
        </Link>
      )}

      <div className="grid grid-cols-2 gap-3">
        {(Object.keys(SERVICES) as ServiceKey[]).map((k, i) => (
          <motion.div key={k} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05, duration: 0.25 }}>
            <ServiceCard k={k} />
          </motion.div>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-2 sm:gap-3 mt-6">
        {HOW.map((h, i) => (
          <div key={h.title} className="rounded-[18px] bg-white/[0.025] ring-1 ring-inset ring-white/[0.05] p-3 sm:p-4">
            <div className="flex items-center gap-2 text-primary">
              <span className="text-[11px] font-semibold tabular-nums">{i + 1}</span>
              <h.icon size={17} weight="duotone" />
            </div>
            <div className="text-[13px] sm:text-[14px] font-semibold mt-2">{h.title}</div>
            <div className="text-[12px] text-muted-foreground mt-0.5 leading-snug">{h.text}</div>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between mt-9 mb-3 px-1">
        <h2 className="text-[18px] font-semibold tracking-[-0.02em]">Your requests</h2>
        <div className="flex gap-1.5" role="tablist" aria-label="Filter requests">
          {([["OPEN", `Open${open.length ? ` · ${open.length}` : ""}`], ["CLOSED", "Past"]] as const).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
              className={cn("rounded-full px-3 py-1.5 text-[12.5px] font-medium transition-colors",
                tab === k ? "bg-primary/15 text-primary" : "text-muted-foreground hover:bg-white/[0.05]")}>
              {l}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-3">{[0, 1].map((i) => <Skeleton key={i} className="h-24 w-full rounded-[22px]" />)}</div>
      ) : shown.length === 0 ? (
        <div className={cn(surface, "p-8 flex flex-col items-center text-center gap-3")}>
          <IconChip icon={Tray} tone="muted" size={48} />
          <div className="text-[15px] font-semibold">{tab === "OPEN" ? "Nothing in progress" : "No past requests yet"}</div>
          <div className="text-[13px] text-muted-foreground max-w-xs">
            {tab === "OPEN" ? "Pick a service above to start. It takes about a minute." : "Finished and cancelled requests will show here."}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {shown.map((r, i) => (
            <motion.div key={r.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04, duration: 0.2 }}>
              <RequestRow r={r} />
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}

function RequestRow({ r }: { r: ConciergeRequest }) {
  const s = SERVICES[r.category as ServiceKey];
  return (
    <Link href={`/concierge/${r.id}`} className={cn(surface, "group block p-4 sm:p-5 hover:ring-white/[0.12] transition-colors")}>
      <div className="flex items-start gap-3.5">
        {s && <IconChip icon={s.icon} tone="plain" size={42} />}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-3">
            <div className="text-[15px] font-semibold tracking-[-0.01em] truncate">{r.title}</div>
            <StatusPill status={r.status} />
          </div>
          <div className="text-[12.5px] text-muted-foreground mt-0.5">
            {s?.label ?? r.category} · {format(new Date(r.createdAt), "d MMM, HH:mm")}
            {r.quotedAmount && <> · <span className="text-foreground/85">{usd(r.quotedAmount)}</span></>}
          </div>
          <div className="mt-3"><MiniProgress status={r.status} /></div>
          <div className="text-[12.5px] text-muted-foreground mt-2 line-clamp-1">{nextLine(r.status, r.quotedAmount)}</div>
        </div>
        <CaretRight size={18} className="text-muted-foreground group-hover:text-primary transition-colors shrink-0 mt-3 hidden sm:block" />
      </div>
    </Link>
  );
}

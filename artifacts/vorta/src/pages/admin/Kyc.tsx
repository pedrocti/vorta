import { useState } from "react";
import { useLocation } from "wouter";
import { format } from "date-fns";
import {
  Inbox, ShieldCheck, ShieldAlert, Clock, ArrowRight, Users, FileCheck,
} from "lucide-react";
import {
  useAdminListKycProfileQueue,
  getAdminListKycProfileQueueQueryKey,
} from "@workspace/api-client-react";
import type { KycProfileQueueEntry } from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

type StatusFilter = "SUBMITTED" | "APPROVED" | "REJECTED" | "DRAFT" | "ALL";

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: "SUBMITTED", label: "Pending review" },
  { value: "APPROVED",  label: "Approved" },
  { value: "REJECTED",  label: "Rejected" },
  { value: "DRAFT",     label: "Draft (in progress)" },
  { value: "ALL",       label: "All statuses" },
];

export default function AdminKyc() {
  const [, setLocation] = useLocation();
  const [status, setStatus] = useState<StatusFilter>("SUBMITTED");

  const { data: entries, isLoading } = useAdminListKycProfileQueue(
    { status },
    { query: { queryKey: getAdminListKycProfileQueueQueryKey({ status }), refetchInterval: 30000 } },
  );

  const submittedCount = entries?.length ?? 0;

  return (
    <div className="space-y-6 page-enter">
      <PageHeader
        title="KYC Review Queue"
        description="Review verification submissions from users. Each row shows a full submission."
      />

      {/* Filter + counts */}
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Select value={status} onValueChange={(v) => setStatus(v as StatusFilter)}>
            <SelectTrigger className="w-[220px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUS_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="text-xs text-muted-foreground">
            {isLoading ? "…" : `${submittedCount} ${submittedCount === 1 ? "user" : "users"}`}
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-24 w-full rounded-xl" />)}
        </div>
      ) : !entries || entries.length === 0 ? (
        <Card className="bg-card/50 backdrop-blur-sm border-border/50">
          <CardContent className="p-0">
            <EmptyState
              icon={status === "SUBMITTED" ? Inbox : Users}
              title={status === "SUBMITTED" ? "Nothing to review" : "No users in this bucket"}
              description={
                status === "SUBMITTED"
                  ? "New KYC submissions will appear here for review."
                  : "Try a different status filter."
              }
              className="border-0 rounded-none bg-transparent"
            />
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {entries.map((e) => <QueueRow key={e.profileId} entry={e} onOpen={() => setLocation(`/admin/kyc/${e.userId}`)} />)}
        </div>
      )}
    </div>
  );
}

function QueueRow({ entry, onOpen }: { entry: KycProfileQueueEntry; onOpen: () => void }) {
  const statusConfig = {
    DRAFT:     { icon: Clock,        label: "In progress",  cls: "bg-secondary/40 text-muted-foreground border-border/50" },
    SUBMITTED: { icon: Clock,        label: "Pending",      cls: "bg-warning/10 text-warning border-warning/30" },
    APPROVED:  { icon: ShieldCheck,  label: "Approved",     cls: "bg-success/10 text-success border-success/30" },
    REJECTED:  { icon: ShieldAlert,  label: "Rejected",     cls: "bg-danger/10 text-danger border-danger/30" },
  }[entry.profileStatus];
  const StatusIcon = statusConfig.icon;

  const screeningPassed = entry.screeningResult === "PASS";
  const screeningNeedsReview = entry.screeningResult === "REVIEW" || entry.screeningResult === "FAIL";

  return (
    <button
      onClick={onOpen}
      className="w-full text-left rounded-xl bg-card/50 backdrop-blur-sm border border-border/50 hover:border-border hover:bg-card transition-all group"
    >
      <div className="p-4 sm:p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <span className={cn(
                "inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.1em] px-2 py-0.5 rounded-full border font-medium",
                statusConfig.cls,
              )}>
                <StatusIcon className="w-3 h-3" />
                {statusConfig.label}
              </span>
              {screeningPassed && (
                <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.1em] px-2 py-0.5 rounded-full bg-success/10 text-success border border-success/30 font-medium">
                  <ShieldCheck className="w-3 h-3" /> Screening PASS
                </span>
              )}
              {screeningNeedsReview && (
                <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.1em] px-2 py-0.5 rounded-full bg-warning/10 text-warning border border-warning/30 font-medium">
                  <ShieldAlert className="w-3 h-3" /> Screening: {entry.screeningResult}
                </span>
              )}
              {entry.primaryTaxResidency && (
                <span className="inline-flex items-center text-[10px] uppercase tracking-[0.1em] px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/30 font-medium">
                  {entry.primaryTaxResidency}
                </span>
              )}
            </div>
            <div className="text-sm font-semibold tracking-tight truncate">
              {entry.legalName || entry.userName || entry.userEmail}
            </div>
            <div className="text-xs text-muted-foreground truncate">
              {entry.userEmail}
              {entry.countryOfResidence && <> · {entry.countryOfResidence}</>}
            </div>

            <div className="flex items-center gap-4 mt-3 text-[11px] text-muted-foreground">
              <span className="flex items-center gap-1">
                <FileCheck className="w-3 h-3" />
                {entry.documentCount}/4 docs
              </span>
              {entry.submittedAt && (
                <span className="flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {format(new Date(entry.submittedAt), "MMM d 'at' HH:mm")}
                </span>
              )}
            </div>
          </div>
          <div className="hidden sm:flex items-center text-xs text-muted-foreground group-hover:text-primary transition-colors shrink-0 self-center">
            Review <ArrowRight className="w-3.5 h-3.5 ml-1" />
          </div>
        </div>
      </div>
    </button>
  );
}

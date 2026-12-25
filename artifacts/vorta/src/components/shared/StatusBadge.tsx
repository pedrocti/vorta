import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

interface StatusBadgeProps {
  status: string;
  className?: string;
}

const statusConfig: Record<string, { label: string; className: string }> = {
  PENDING: { label: "Pending", className: "bg-warning/10 text-warning border-warning/20" },
  PROCESSING: { label: "Processing", className: "bg-primary/10 text-primary border-primary/20" },
  COMPLETED: { label: "Completed", className: "bg-success/10 text-success border-success/20" },
  FAILED: { label: "Failed", className: "bg-danger/10 text-danger border-danger/20" },
  CANCELLED: { label: "Cancelled", className: "bg-muted text-muted-foreground border-border" },
  APPROVED: { label: "Approved", className: "bg-success/10 text-success border-success/20" },
  REJECTED: { label: "Rejected", className: "bg-danger/10 text-danger border-danger/20" },
  NOT_STARTED: { label: "Not Started", className: "bg-muted text-muted-foreground border-border" },
  REQUESTED: { label: "Awaiting instructions", className: "bg-warning/10 text-warning border-warning/20" },
  INSTRUCTIONS_SENT: { label: "Ready to pay", className: "bg-primary/10 text-primary border-primary/20" },
  PAID: { label: "Verifying payment", className: "bg-warning/10 text-warning border-warning/20" },
};

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const config = statusConfig[status] || { label: status, className: "bg-secondary text-secondary-foreground" };

  return (
    <Badge variant="outline" className={cn("font-medium", config.className, className)}>
      {config.label}
    </Badge>
  );
}

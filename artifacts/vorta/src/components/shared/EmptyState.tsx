import { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon: React.ElementType;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ icon: Icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center justify-center py-16 px-4 text-center border border-dashed border-border/50 rounded-xl bg-card/20", className)}>
      <div className="w-16 h-16 rounded-full bg-secondary/50 flex items-center justify-center mb-6 border border-border/50">
        <Icon className="w-8 h-8 text-muted-foreground" />
      </div>
      <h3 className="text-lg font-medium text-foreground mb-2">{title}</h3>
      <p className="text-sm text-muted-foreground max-w-[280px] mb-6">{description}</p>
      {action}
    </div>
  );
}

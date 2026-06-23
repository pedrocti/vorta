import { ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface StatCardProps {
  title: string;
  value: string | ReactNode;
  icon: React.ElementType;
  trend?: {
    value: number;
    label: string;
    isPositive?: boolean;
  };
  className?: string;
}

export function StatCard({ title, value, icon: Icon, trend, className }: StatCardProps) {
  return (
    <Card className={cn("overflow-hidden border-border/50 bg-card/50 backdrop-blur-sm", className)}>
      <CardContent className="p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-medium text-muted-foreground">{title}</h3>
          <div className="w-8 h-8 rounded-md bg-secondary/50 flex items-center justify-center border border-border/50">
            <Icon className="w-4 h-4 text-primary" />
          </div>
        </div>
        
        <div className="flex flex-col gap-1">
          <div className="text-2xl font-semibold tracking-tight">{value}</div>
          
          {trend && (
            <div className="flex items-center gap-1.5 mt-1 text-xs">
              <span className={cn("font-medium", trend.isPositive ?? trend.value > 0 ? "text-success" : "text-danger")}>
                {trend.isPositive ?? trend.value > 0 ? "+" : ""}{trend.value}%
              </span>
              <span className="text-muted-foreground">{trend.label}</span>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

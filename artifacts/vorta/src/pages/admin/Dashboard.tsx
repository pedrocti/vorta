import { useGetAdminStats, useGetAdminRecentActivity } from "@workspace/api-client-react";
import { Users, FileCheck, ArrowUpRight, DollarSign, Activity } from "lucide-react";
import { format } from "date-fns";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatCard } from "@/components/shared/StatCard";
import { MoneyDisplay } from "@/components/shared/MoneyDisplay";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function AdminDashboard() {
  const { data: stats, isLoading: statsLoading } = useGetAdminStats();
  const { data: activity, isLoading: activityLoading } = useGetAdminRecentActivity();

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <PageHeader 
        title="Admin Overview" 
        description="Platform statistics and recent activity."
      />

      {statsLoading || !stats ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-32 w-full rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Total Users"
            value={stats.totalUsers.toLocaleString()}
            icon={Users}
            trend={{ value: stats.newUsersToday, label: "new today", isPositive: true }}
          />
          <StatCard
            title="Pending KYC"
            value={stats.pendingKyc.toLocaleString()}
            icon={FileCheck}
          />
          <StatCard
            title="Pending Withdrawals"
            value={stats.pendingWithdrawals.toLocaleString()}
            icon={ArrowUpRight}
          />
          <StatCard
            title="Total AUM"
            value={<MoneyDisplay value={stats.totalAum} currency="USDT" showSign={false} />}
            icon={DollarSign}
          />
        </div>
      )}

      <Card className="bg-card/50 backdrop-blur-sm border-border/50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Activity className="w-5 h-5 text-primary" />
            Recent Platform Activity
          </CardTitle>
        </CardHeader>
        <CardContent>
          {activityLoading ? (
            <div className="space-y-4">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-16 w-full rounded-lg" />
              ))}
            </div>
          ) : !activity || activity.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground text-sm">
              No recent activity
            </div>
          ) : (
            <div className="space-y-4">
              {activity.map((item) => (
                <div key={item.id} className="flex items-start gap-4 p-3 hover:bg-secondary/20 rounded-lg transition-colors border border-border/50">
                  <div className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center shrink-0 mt-0.5">
                    <Activity className="w-4 h-4 text-muted-foreground" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-medium text-sm text-foreground capitalize truncate">{item.type.replace(/_/g, ' ')}</span>
                      <span className="text-xs text-muted-foreground shrink-0">{format(new Date(item.createdAt), "MMM d, h:mm a")}</span>
                    </div>
                    <p className="text-sm text-muted-foreground truncate">{item.description}</p>
                    {item.userEmail && <p className="text-xs text-primary mt-1">{item.userEmail}</p>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

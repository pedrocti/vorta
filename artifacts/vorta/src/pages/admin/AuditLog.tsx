import { useState } from "react";
import { format } from "date-fns";
import { ScrollText } from "lucide-react";
import { useGetAuditLog } from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default function AdminAuditLog() {
  const [page, setPage] = useState(1);
  const [action, setAction] = useState("");

  const { data, isLoading } = useGetAuditLog({
    page,
    limit: 50,
    ...(action && { action }),
  });

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <PageHeader 
        title="Audit Log" 
        description="System-wide administrative action history."
      />

      <div className="flex flex-col sm:flex-row gap-4 mb-6">
        <div className="w-full sm:w-64">
          <Input 
            placeholder="Filter by action..." 
            value={action}
            onChange={(e) => { setAction(e.target.value); setPage(1); }}
            className="bg-card"
          />
        </div>
      </div>

      <Card className="bg-card/50 backdrop-blur-sm border-border/50">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="px-6 py-4 space-y-4">
              {[...Array(10)].map((_, i) => (
                <Skeleton key={i} className="h-12 w-full rounded-lg" />
              ))}
            </div>
          ) : data?.entries.length === 0 ? (
            <EmptyState 
              icon={ScrollText}
              title="No logs found"
              description="No audit logs match your search criteria."
              className="border-0 rounded-none bg-transparent py-24"
            />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-border/50 hover:bg-transparent">
                    <TableHead>Timestamp</TableHead>
                    <TableHead>Admin</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Target</TableHead>
                    <TableHead>IP Address</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data?.entries.map((entry) => (
                    <TableRow key={entry.id} className="border-border/50 border-b hover:bg-secondary/20">
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {format(new Date(entry.createdAt), "yyyy-MM-dd HH:mm:ss")}
                      </TableCell>
                      <TableCell className="text-sm font-medium">
                        {entry.adminEmail || entry.adminId.substring(0,8)+'...'}
                      </TableCell>
                      <TableCell>
                        <span className="text-xs font-mono px-2 py-1 rounded-md bg-secondary text-secondary-foreground border border-border">
                          {entry.action}
                        </span>
                      </TableCell>
                      <TableCell className="text-sm">
                        <span className="text-muted-foreground">{entry.targetType}:</span> {entry.targetId.substring(0,8)+'...'}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground font-mono">
                        {entry.ipAddress}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
      
      {data && data.total > data.limit && (
        <div className="flex justify-center items-center gap-4 mt-6">
          <Button 
            variant="outline" 
            size="sm" 
            onClick={() => setPage(p => Math.max(1, p - 1))}
            disabled={page === 1}
          >
            Previous
          </Button>
          <span className="text-sm text-muted-foreground">
            Page {page} of {Math.ceil(data.total / data.limit)}
          </span>
          <Button 
            variant="outline" 
            size="sm" 
            onClick={() => setPage(p => p + 1)}
            disabled={page >= Math.ceil(data.total / data.limit)}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );
}

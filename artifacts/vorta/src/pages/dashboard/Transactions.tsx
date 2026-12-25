import { useState } from "react";
import { format } from "date-fns";
import { Receipt } from "lucide-react";
import { useGetTransactions, useGetDashboardSummary } from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { TransactionRow } from "@/components/shared/TransactionRow";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";

export default function Transactions() {
  const [page, setPage] = useState(1);
  const [currency, setCurrency] = useState<string>("ALL");
  const [type, setType] = useState<string>("ALL");
  const [status, setStatus] = useState<string>("ALL");
  const { data: summary } = useGetDashboardSummary();
  const showCurrencyFilter = !!summary?.overview && !summary.overview.usdAccounting && summary.overview.accounts.length > 1;

  const { data, isLoading } = useGetTransactions({
    page,
    limit: 20,
    ...(currency !== "ALL" && { currency }),
    ...(type !== "ALL" && { type }),
    ...(status !== "ALL" && { status }),
  });

  return (
    <div className="space-y-6 page-enter">
      <PageHeader 
        title="Transactions" 
        description="Your complete transaction history."
        actions={
          <Button variant="outline" size="sm" className="hidden sm:flex" disabled>
            Export CSV
          </Button>
        }
      />

      <div className="flex flex-col sm:flex-row gap-4 mb-6">
        {/* Only useful while a user still holds more than one currency. */}
        {showCurrencyFilter && (
        <Select value={currency} onValueChange={(v) => { setCurrency(v); setPage(1); }}>
          <SelectTrigger className="w-[140px] bg-card border-border">
            <SelectValue placeholder="Currency" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Currencies</SelectItem>
            <SelectItem value="USDT">USDT</SelectItem>
            <SelectItem value="USD">USD</SelectItem>
            <SelectItem value="GBP">GBP</SelectItem>
            <SelectItem value="EUR">EUR</SelectItem>
          </SelectContent>
        </Select>
        )}

        <Select value={type} onValueChange={(v) => { setType(v); setPage(1); }}>
          <SelectTrigger className="w-[140px] bg-card border-border">
            <SelectValue placeholder="Type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Types</SelectItem>
            <SelectItem value="DEPOSIT">Deposit</SelectItem>
            <SelectItem value="WITHDRAWAL">Withdrawal</SelectItem>
            <SelectItem value="TRANSFER_IN">Transfer In</SelectItem>
            <SelectItem value="TRANSFER_OUT">Transfer Out</SelectItem>
            <SelectItem value="INVESTMENT">Investment</SelectItem>
          </SelectContent>
        </Select>

        <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }}>
          <SelectTrigger className="w-[140px] bg-card border-border">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Status</SelectItem>
            <SelectItem value="COMPLETED">Completed</SelectItem>
            <SelectItem value="PENDING">Pending</SelectItem>
            <SelectItem value="PROCESSING">Processing</SelectItem>
            <SelectItem value="FAILED">Failed</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Card className="bg-card/50 backdrop-blur-sm border-border/50">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="px-6 py-4 space-y-4">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-16 w-full rounded-lg" />
              ))}
            </div>
          ) : data?.transactions.length === 0 ? (
            <EmptyState 
              icon={Receipt}
              title="No transactions found"
              description="You haven't made any transactions matching these filters yet."
              className="border-0 rounded-none bg-transparent"
            />
          ) : (
            <div className="px-6 flex flex-col">
              {data?.transactions.map((tx) => (
                <TransactionRow key={tx.id} transaction={tx} />
              ))}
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

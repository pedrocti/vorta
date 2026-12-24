import { useState } from "react";
import { format } from "date-fns";
import { ArrowRightLeft } from "lucide-react";
import { useGetAdminTransactions } from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default function AdminTransactions() {
  const [page, setPage] = useState(1);
  const [userId, setUserId] = useState("");
  const [status, setStatus] = useState("ALL");
  const [type, setType] = useState("ALL");

  const { data, isLoading, isError } = useGetAdminTransactions({
    page,
    limit: 25,
    ...(userId.trim() ? { userId: userId.trim() } : {}),
    ...(status !== "ALL" ? { status } : {}),
    ...(type !== "ALL" ? { type } : {}),
  });

  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  return (
    <div className="space-y-6 page-enter">
      <PageHeader
        title="Transactions"
        description="Read-only platform-wide transaction history and status monitoring."
      />

      <div className="flex flex-col lg:flex-row gap-3">
        <Input
          placeholder="Filter by exact user ID..."
          value={userId}
          onChange={(event) => { setUserId(event.target.value); setPage(1); }}
          className="bg-card lg:max-w-sm"
        />
        <Select value={type} onValueChange={(value) => { setType(value); setPage(1); }}>
          <SelectTrigger className="bg-card lg:w-48"><SelectValue placeholder="Transaction type" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All transaction types</SelectItem>
            <SelectItem value="DEPOSIT">Deposit</SelectItem>
            <SelectItem value="WITHDRAWAL">Withdrawal</SelectItem>
            <SelectItem value="TRANSFER_IN">Transfer in</SelectItem>
            <SelectItem value="TRANSFER_OUT">Transfer out</SelectItem>
            <SelectItem value="INVESTMENT">Investment</SelectItem>
            <SelectItem value="ROI_CREDIT">ROI credit</SelectItem>
            <SelectItem value="GIFT_SENT">Gift sent</SelectItem>
            <SelectItem value="GIFT_RECEIVED">Gift received</SelectItem>
            <SelectItem value="FLIGHT_PURCHASE">Flight purchase</SelectItem>
            <SelectItem value="TICKET_PURCHASE">Ticket purchase</SelectItem>
            <SelectItem value="FEE">Fee</SelectItem>
            <SelectItem value="REFUND">Refund</SelectItem>
            <SelectItem value="BILL_PAYMENT">Bill payment</SelectItem>
            <SelectItem value="CONVERSION">Conversion</SelectItem>
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={(value) => { setStatus(value); setPage(1); }}>
          <SelectTrigger className="bg-card lg:w-48"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All statuses</SelectItem>
            <SelectItem value="PENDING">Pending</SelectItem>
            <SelectItem value="PROCESSING">Processing</SelectItem>
            <SelectItem value="COMPLETED">Completed</SelectItem>
            <SelectItem value="FAILED">Failed</SelectItem>
            <SelectItem value="CANCELLED">Cancelled</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Card className="bg-card/50 border-border/50">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="px-6 py-4 space-y-4">{Array.from({ length: 8 }).map((_, index) => <Skeleton key={index} className="h-12 w-full rounded-lg" />)}</div>
          ) : isError ? (
            <div className="p-8 text-center text-sm text-destructive">Unable to load transactions. Please refresh and try again.</div>
          ) : !data?.transactions.length ? (
            <EmptyState icon={ArrowRightLeft} title="No transactions found" description="No transactions match the selected filters." className="border-0 rounded-none bg-transparent py-20" />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-border/50 hover:bg-transparent">
                    <TableHead>Date</TableHead>
                    <TableHead>Reference</TableHead>
                    <TableHead>User ID</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Balance after</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.transactions.map((transaction) => (
                    <TableRow key={transaction.id} className="border-border/50">
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{format(new Date(transaction.createdAt), "yyyy-MM-dd HH:mm")}</TableCell>
                      <TableCell className="font-mono text-xs">{transaction.reference || transaction.id.slice(0, 10)}</TableCell>
                      <TableCell className="font-mono text-xs">{transaction.userId.slice(0, 12)}…</TableCell>
                      <TableCell className="text-xs">{transaction.type.replace(/_/g, " ")}</TableCell>
                      <TableCell className="whitespace-nowrap font-medium">{transaction.amount} {transaction.currency}</TableCell>
                      <TableCell><StatusBadge status={transaction.status} /></TableCell>
                      <TableCell className="whitespace-nowrap text-xs">{transaction.balanceAfter} {transaction.currency}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {data && data.total > data.limit && (
        <div className="flex justify-center items-center gap-4">
          <Button variant="outline" size="sm" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1}>Previous</Button>
          <span className="text-sm text-muted-foreground">Page {page} of {pages} · {data.total.toLocaleString()} transactions</span>
          <Button variant="outline" size="sm" onClick={() => setPage((current) => Math.min(pages, current + 1))} disabled={page >= pages}>Next</Button>
        </div>
      )}
    </div>
  );
}

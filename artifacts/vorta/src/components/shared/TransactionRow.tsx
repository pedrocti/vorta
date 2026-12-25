import { format } from "date-fns";
import { ArrowDownLeft, ArrowUpRight, RefreshCw, Send, Gift, Plane, Ticket, Receipt, RotateCcw, PiggyBank } from "lucide-react";
import { MoneyDisplay } from "./MoneyDisplay";
import { StatusBadge } from "./StatusBadge";
import { Transaction } from "@workspace/api-client-react";

interface TransactionRowProps {
  transaction: Transaction;
}

const typeConfig: Record<string, { icon: any; color: string; label: string }> = {
  DEPOSIT: { icon: ArrowDownLeft, color: "text-success bg-success/10", label: "Deposit" },
  WITHDRAWAL: { icon: ArrowUpRight, color: "text-foreground bg-secondary", label: "Withdrawal" },
  TRANSFER_IN: { icon: ArrowDownLeft, color: "text-success bg-success/10", label: "Transfer In" },
  TRANSFER_OUT: { icon: ArrowUpRight, color: "text-foreground bg-secondary", label: "Transfer Out" },
  INVESTMENT: { icon: RefreshCw, color: "text-primary bg-primary/10", label: "Investment" },
  ROI_CREDIT: { icon: ArrowDownLeft, color: "text-success bg-success/10", label: "ROI Credit" },
  GIFT_SENT: { icon: Gift, color: "text-foreground bg-secondary", label: "Gift Sent" },
  GIFT_RECEIVED: { icon: Gift, color: "text-success bg-success/10", label: "Gift Received" },
  FLIGHT_PURCHASE: { icon: Plane, color: "text-foreground bg-secondary", label: "Flight" },
  TICKET_PURCHASE: { icon: Ticket, color: "text-foreground bg-secondary", label: "Ticket" },
  FEE: { icon: Receipt, color: "text-danger bg-danger/10", label: "Fee" },
  REFUND: { icon: RotateCcw, color: "text-success bg-success/10", label: "Refund" },
  BILL_PAYMENT: { icon: Receipt, color: "text-foreground bg-secondary", label: "Bill payment" },
  CONVERSION: { icon: RefreshCw, color: "text-primary bg-primary/10", label: "Conversion" },
  SAVINGS_DEPOSIT: { icon: PiggyBank, color: "text-primary bg-primary/10", label: "To savings" },
  SAVINGS_WITHDRAWAL: { icon: PiggyBank, color: "text-success bg-success/10", label: "From savings" },
};

export function TransactionRow({ transaction }: TransactionRowProps) {
  const config = typeConfig[transaction.type] || typeConfig.WITHDRAWAL;
  const Icon = config.icon;
  const isPositive = transaction.type === "CONVERSION"
    ? parseFloat(transaction.balanceAfter) > parseFloat(transaction.balanceBefore)
    : ["DEPOSIT", "TRANSFER_IN", "ROI_CREDIT", "GIFT_RECEIVED", "REFUND", "SAVINGS_WITHDRAWAL"].includes(transaction.type);

  return (
    <div className="flex items-center justify-between py-4 border-b border-border/50 last:border-0 hover:bg-secondary/20 px-2 -mx-2 rounded-lg transition-colors cursor-pointer group">
      <div className="flex items-center gap-4">
        <div className={`w-10 h-10 rounded-full flex items-center justify-center ${config.color}`}>
          <Icon className="w-4 h-4" />
        </div>
        <div>
          <div className="font-medium text-foreground text-sm group-hover:text-primary transition-colors">{transaction.description || config.label}</div>
          <div className="text-xs text-muted-foreground mt-0.5">
            {format(new Date(transaction.createdAt), "MMM d, yyyy • h:mm a")}
          </div>
        </div>
      </div>
      
      <div className="flex flex-col items-end gap-1">
        <MoneyDisplay 
          value={isPositive ? transaction.amount : `-${transaction.amount}`} 
          currency={transaction.currency} 
          showSign={true}
          size="sm"
        />
        <StatusBadge status={transaction.status} className="text-[10px] h-5 px-1.5" />
      </div>
    </div>
  );
}

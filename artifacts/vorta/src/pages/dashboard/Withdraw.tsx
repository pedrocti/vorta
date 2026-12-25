import { Link } from "wouter";
import { CaretRight, ClockCounterClockwise, ShieldCheck } from "@phosphor-icons/react";
import { IconChip, surface } from "@/components/home/HomeParts";
import { StepHeader } from "@/components/deposit/DepositParts";
import { WITHDRAW_METHODS } from "@/components/withdraw/WithdrawParts";
import { cn } from "@/lib/utils";

// Step 1 of a withdrawal: pick where the money goes. Same choices as a transfer
// out of VortaHive: crypto, bank wire, ACH, SEPA/SWIFT or an online wallet.
export default function Withdraw() {
  return (
    <div className="max-w-xl mx-auto page-enter">
      <StepHeader back="/dashboard" backLabel="Back to dashboard" title="Withdraw"
        sub="Choose where you want to send money from your VortaHive balance." />

      <div className={cn(surface, "p-2")} role="list" aria-label="Withdrawal methods">
        {WITHDRAW_METHODS.map((m, i) => (
          <Link
            key={m.slug}
            href={m.href}
            role="listitem"
            className={cn(
              "w-full flex items-center gap-4 px-3.5 py-3.5 rounded-[20px] text-left transition-colors hover:bg-white/[0.035] active:bg-white/[0.06]",
              i > 0 && "border-t border-white/[0.04] rounded-t-none",
            )}
          >
            <IconChip icon={m.icon} tone={i === 0 ? "gold" : "plain"} size={48} />
            <span className="flex-1 min-w-0">
              <span className="block text-[15.5px] font-medium text-foreground">{m.title}</span>
              <span className="block text-[12.5px] text-muted-foreground mt-0.5 truncate">{m.sub}</span>
            </span>
            <CaretRight size={18} className="text-muted-foreground shrink-0" />
          </Link>
        ))}
      </div>

      <Link href="/withdraw/history"
        className={cn(surface, "mt-3 flex items-center gap-3 px-5 py-4 text-[14px] text-foreground hover:bg-white/[0.03] transition-colors")}>
        <ClockCounterClockwise size={20} weight="duotone" className="text-primary" />
        <span className="flex-1">Withdrawal history</span>
        <CaretRight size={16} className="text-muted-foreground" />
      </Link>

      <p className="flex items-center justify-center gap-1.5 text-[12px] text-muted-foreground mt-5 text-center px-4">
        <ShieldCheck size={15} weight="duotone" className="text-primary shrink-0" />
        Every withdrawal is reviewed by our team before it's sent.
      </p>
    </div>
  );
}

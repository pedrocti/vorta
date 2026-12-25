import { Redirect } from "wouter";
import { CaretRight, ShieldCheck } from "@phosphor-icons/react";
import { IconChip, surface } from "@/components/home/HomeParts";
import { DEPOSIT_METHODS, StepHeader } from "@/components/deposit/DepositParts";
import { useBeeNavigate } from "@/components/deposit/BeeLoader";
import { cn } from "@/lib/utils";

// Step 1 of a deposit: pick a method. Each one opens its own page after the bees.
export default function Deposit() {
  const { go, loader } = useBeeNavigate();

  // Old links such as /deposit?method=merchant go straight to the method's page.
  const legacy = new URLSearchParams(window.location.search).get("method");
  const legacyTarget = DEPOSIT_METHODS.find((m) => m.id === legacy);
  if (legacyTarget) return <Redirect to={legacyTarget.href} replace />;

  return (
    <div className="max-w-xl mx-auto page-enter">
      <StepHeader back="/dashboard" backLabel="Back to dashboard" title="Deposit"
        sub="Choose how you want to add money to your VortaHive balance." />

      <div className={cn(surface, "p-2")} role="list" aria-label="Deposit methods">
        {DEPOSIT_METHODS.map((m, i) => (
          <button
            key={m.id}
            role="listitem"
            onClick={() => go(m.href, m.opening)}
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
          </button>
        ))}
      </div>

      <p className="flex items-center justify-center gap-1.5 text-[12px] text-muted-foreground mt-5">
        <ShieldCheck size={15} weight="duotone" className="text-primary" />
        Deposits are credited to your USD balance.
      </p>

      {loader}
    </div>
  );
}

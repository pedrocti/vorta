import { StepHeader } from "@/components/deposit/DepositParts";
import { surface } from "@/components/home/HomeParts";
import { NO_FEE_NOTICE } from "@/components/loans/LoanParts";
import { cn } from "@/lib/utils";

const POINTS: [string, string][] = [
  ["Applying isn't approval", "Submitting an application doesn't mean a loan has been offered or approved. Every application is reviewed by our team and is subject to approval and eligibility checks."],
  ["We'll contact you", "If we can take your application further, our team will contact you using the details you gave us to discuss the next steps, which may include confirming your identity and documents."],
  ["Nothing is final until you agree", "Any loan amount, rate, repayment schedule and fees are set out in a separate agreement before anything is final. You're free to decline it."],
  ["Lending partners", "Vorta may arrange loans through regulated lending partners. If so, we'll tell you who the lender is and share your application with them only with your consent."],
  ["No fees to apply", NO_FEE_NOTICE],
  ["Your information", "We use what you tell us here only to assess your application and contact you about it, as described in our Privacy Policy. Give accurate information: false information can lead to your application being declined."],
  ["Withdrawing", "You can withdraw your application at any time while it's being reviewed."],
];

export default function LoanTerms() {
  return (
    <div className="max-w-xl mx-auto page-enter">
      <StepHeader back="/loans" backLabel="Back to loans" title="Loan application terms" sub="Please read these before you apply." />
      <div className={cn(surface, "p-6 space-y-5")}>
        {POINTS.map(([h, p]) => (
          <section key={h}>
            <h2 className="text-[14.5px] font-semibold text-foreground">{h}</h2>
            <p className="text-[13.5px] text-muted-foreground leading-relaxed mt-1">{p}</p>
          </section>
        ))}
      </div>
    </div>
  );
}

import { UnavailableMethod } from "@/components/deposit/UnavailableMethod";
import { StepHeader, methodById } from "@/components/deposit/DepositParts";

// Step 2 (card or bank): not offered in the user's region yet.
export default function DepositUnavailable({ kind }: { kind: "card" | "bank" }) {
  const m = methodById(kind);
  return (
    <div className="max-w-xl mx-auto page-enter">
      <StepHeader back="/deposit" title={kind === "card" ? "Card deposit" : "Bank transfer"} sub={m.sub} />
      <UnavailableMethod kind={kind} />
    </div>
  );
}

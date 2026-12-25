import { Redirect, useParams } from "wouter";
import TransferWizard from "@/pages/dashboard/TransferNew";
import { methodBySlug } from "@/components/withdraw/WithdrawParts";

// Bank wire, ACH, SEPA/SWIFT and online wallets: the transfer flow, with the
// destination already chosen. Same API, fees quote and admin review as transfers.
export default function WithdrawExternal() {
  const { method } = useParams<{ method: string }>();
  const m = methodBySlug(method ?? "");
  if (!m?.dest) return <Redirect to="/withdraw" replace />;
  return <TransferWizard key={m.dest} presetDest={m.dest} />;
}

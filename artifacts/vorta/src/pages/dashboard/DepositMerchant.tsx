import { MerchantDepositPanel } from "@/components/deposit/MerchantDepositPanel";
import { StepHeader } from "@/components/deposit/DepositParts";

// Step 2 (merchant): ask for a merchant, then follow the request page.
export default function DepositMerchant() {
  return (
    <div className="max-w-3xl mx-auto page-enter">
      <StepHeader back="/deposit" title="Merchant deposit"
        sub="Pay a verified merchant in your currency and we credit your balance." />
      <MerchantDepositPanel />
    </div>
  );
}

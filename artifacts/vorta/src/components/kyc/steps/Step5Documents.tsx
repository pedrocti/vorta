import { useMemo } from "react";
import { AlertCircle } from "lucide-react";
import { StepCard } from "../form";
import { KycUploader } from "@/components/kyc/KycUploader";
import { useGetKycDocuments } from "@workspace/api-client-react";
import type { KycDocument } from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";

type DocumentType = "ID_FRONT" | "ID_BACK" | "PROOF_OF_ADDRESS" | "SELFIE";

const REQUIRED_DOCS: DocumentType[] = ["ID_FRONT", "ID_BACK", "PROOF_OF_ADDRESS", "SELFIE"];

export function Step5Documents() {
  const { data: docs, isLoading } = useGetKycDocuments();

  const byType = useMemo(() => {
    const map = new Map<DocumentType, KycDocument>();
    if (docs) {
      for (const doc of docs) {
        map.set(doc.documentType as DocumentType, doc);
      }
    }
    return map;
  }, [docs]);

  const submittedCount = REQUIRED_DOCS.filter((t) => byType.has(t)).length;

  return (
    <StepCard
      title="Documents"
      description={`Upload each of the four required documents. ${submittedCount}/${REQUIRED_DOCS.length} uploaded.`}
    >
      <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 flex items-start gap-2.5 text-xs text-foreground/85">
        <AlertCircle className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        <div>
          The name and address on your documents must match what you entered on previous steps.
          Mismatched documents will delay review.
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-52 w-full rounded-xl" />)}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {REQUIRED_DOCS.map((type) => (
            <KycUploader
              key={type}
              documentType={type}
              existing={byType.get(type) ?? null}
            />
          ))}
        </div>
      )}
    </StepCard>
  );
}

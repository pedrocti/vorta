import { useState } from "react";
import { useLocation } from "wouter";
import { ArrowLeft, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { useAdminCreatePaymentLink, getAdminListPaymentLinksQueryKey } from "@workspace/api-client-react";
import type { PaymentLinkCreateInput } from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PaymentLinkForm, emptyForm, formProblem, toPayload } from "@/components/payments/PaymentLinkForm";

// Can be opened pre-filled from a concierge request:
// /admin/payment-links/new?user=…&userLabel=…&concierge=…&title=…&amount=…
export default function AdminPaymentLinkNew() {
  const [, setLocation] = useLocation();
  const qc = useQueryClient();
  const createMut = useAdminCreatePaymentLink();
  const [value, setValue] = useState(() => {
    const q = new URLSearchParams(window.location.search);
    return {
      ...emptyForm(),
      userId: q.get("user") ?? "", userLabel: q.get("userLabel") ?? "", conciergeRequestId: q.get("concierge") ?? "",
      title: q.get("title") ?? "", amount: q.get("amount") ?? "",
    };
  });
  const problem = formProblem(value, false);

  const submit = () => {
    if (problem) { toast.error(problem); return; }
    createMut.mutate({ data: toPayload(value, false) as PaymentLinkCreateInput }, {
      onSuccess: (link) => {
        qc.invalidateQueries({ queryKey: getAdminListPaymentLinksQueryKey() });
        toast.success(`Payment link ${link.reference} created`);
        setLocation(`/admin/payment-links/${link.id}`);
      },
      onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Couldn't create the link"),
    });
  };

  return (
    <div className="space-y-6 page-enter max-w-2xl">
      <Button variant="ghost" size="sm" onClick={() => setLocation("/admin/payment-links")}><ArrowLeft className="w-4 h-4 mr-1" /> Payment links</Button>
      <PageHeader title="New payment link" description="The client opens the link, sees these details and tells you when they've paid." />
      {value.conciergeRequestId && <p className="text-[12.5px] text-muted-foreground -mt-3">Linked to concierge request {value.conciergeRequestId}.</p>}
      <Card className="bg-card/50 border-border/50"><CardContent className="p-5 sm:p-6">
        <PaymentLinkForm value={value} onChange={setValue} />
      </CardContent></Card>
      <div className="flex items-center justify-end gap-3">
        {problem && <span className="text-[12px] text-muted-foreground">{problem}</span>}
        <Button onClick={submit} disabled={createMut.isPending || !!problem}>
          {createMut.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}Create link
        </Button>
      </div>
    </div>
  );
}

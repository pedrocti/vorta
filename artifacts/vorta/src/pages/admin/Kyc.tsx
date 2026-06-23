import { useState } from "react";
import { format } from "date-fns";
import { FileCheck, ExternalLink, Loader2, Check, X } from "lucide-react";
import { toast } from "sonner";
import { useGetAdminKycQueue, useReviewKycDocument, getGetAdminKycQueueQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { EmptyState } from "@/components/shared/EmptyState";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const docTypeLabels: Record<string, string> = {
  ID_FRONT: "ID Card (Front)",
  ID_BACK: "ID Card (Back)",
  PROOF_OF_ADDRESS: "Proof of Address",
  SELFIE: "Selfie",
};

export default function AdminKyc() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("PENDING");
  
  const [reviewDialogOpen, setReviewDialogOpen] = useState(false);
  const [selectedDoc, setSelectedDoc] = useState<any>(null);
  const [reviewNotes, setReviewNotes] = useState("");
  const [reviewStatus, setReviewStatus] = useState<"APPROVED" | "REJECTED" | null>(null);

  const { data, isLoading } = useGetAdminKycQueue({
    page,
    limit: 20,
    ...(status !== "ALL" && { status }),
  });

  const reviewMut = useReviewKycDocument();

  const handleReviewSubmit = () => {
    if (!selectedDoc || !reviewStatus) return;
    
    reviewMut.mutate({
      id: selectedDoc.id,
      data: {
        status: reviewStatus,
        reviewNotes: reviewNotes || undefined,
      }
    }, {
      onSuccess: () => {
        toast.success(`Document ${reviewStatus.toLowerCase()} successfully`);
        setReviewDialogOpen(false);
        setReviewNotes("");
        setReviewStatus(null);
        setSelectedDoc(null);
        queryClient.invalidateQueries({ queryKey: getGetAdminKycQueueQueryKey() });
      },
      onError: (err: any) => {
        toast.error(err.message || "Failed to submit review");
      }
    });
  };

  const openReviewDialog = (doc: any, action: "APPROVED" | "REJECTED") => {
    setSelectedDoc(doc);
    setReviewStatus(action);
    setReviewNotes("");
    setReviewDialogOpen(true);
  };

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <PageHeader 
        title="KYC Queue" 
        description="Review and process user verification documents."
      />

      <div className="flex flex-col sm:flex-row gap-4 mb-6">
        <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }}>
          <SelectTrigger className="w-[180px] bg-card border-border">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Documents</SelectItem>
            <SelectItem value="PENDING">Pending Review</SelectItem>
            <SelectItem value="APPROVED">Approved</SelectItem>
            <SelectItem value="REJECTED">Rejected</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-48 rounded-xl" />
          ))}
        </div>
      ) : data?.documents.length === 0 ? (
        <Card className="bg-card/50 backdrop-blur-sm border-border/50">
          <CardContent className="p-0">
            <EmptyState 
              icon={FileCheck}
              title="Queue is empty"
              description="There are no documents matching the current filter."
              className="border-0 rounded-none bg-transparent py-24"
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data?.documents.map((doc) => (
            <Card key={doc.id} className="bg-card/50 border-border/50 overflow-hidden flex flex-col">
              <CardHeader className="pb-3 border-b border-border/50">
                <div className="flex justify-between items-start">
                  <div>
                    <CardTitle className="text-base">{docTypeLabels[doc.documentType]}</CardTitle>
                    <CardDescription className="text-xs mt-1">User ID: {doc.userId.substring(0, 8)}...</CardDescription>
                  </div>
                  <StatusBadge status={doc.status} />
                </div>
              </CardHeader>
              <CardContent className="p-4 flex-1 flex flex-col">
                <div className="mb-4">
                  <p className="text-xs text-muted-foreground mb-1">Submitted</p>
                  <p className="text-sm font-medium">{format(new Date(doc.createdAt), "MMM d, yyyy h:mm a")}</p>
                </div>
                
                <div className="bg-secondary/50 rounded p-3 mb-4 flex items-center justify-between">
                  <span className="text-sm font-medium">Document File</span>
                  <a href={doc.fileUrl} target="_blank" rel="noreferrer" className="text-primary hover:underline text-xs flex items-center gap-1">
                    View <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                
                {doc.reviewNotes && (
                  <div className="bg-muted p-3 rounded mb-4 text-sm">
                    <span className="font-semibold block mb-1">Review Notes:</span>
                    {doc.reviewNotes}
                  </div>
                )}
                
                <div className="mt-auto pt-4 flex gap-2">
                  {doc.status === 'PENDING' && (
                    <>
                      <Button variant="outline" className="flex-1 text-danger border-danger/50 hover:bg-danger/10 hover:text-danger" onClick={() => openReviewDialog(doc, "REJECTED")}>
                        <X className="w-4 h-4 mr-2" /> Reject
                      </Button>
                      <Button className="flex-1 bg-success text-success-foreground hover:bg-success/90" onClick={() => openReviewDialog(doc, "APPROVED")}>
                        <Check className="w-4 h-4 mr-2" /> Approve
                      </Button>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      
      {data && data.total > data.limit && (
        <div className="flex justify-center items-center gap-4 mt-6">
          <Button 
            variant="outline" 
            size="sm" 
            onClick={() => setPage(p => Math.max(1, p - 1))}
            disabled={page === 1}
          >
            Previous
          </Button>
          <span className="text-sm text-muted-foreground">
            Page {page} of {Math.ceil(data.total / data.limit)}
          </span>
          <Button 
            variant="outline" 
            size="sm" 
            onClick={() => setPage(p => p + 1)}
            disabled={page >= Math.ceil(data.total / data.limit)}
          >
            Next
          </Button>
        </div>
      )}

      <Dialog open={reviewDialogOpen} onOpenChange={setReviewDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{reviewStatus === 'APPROVED' ? 'Approve' : 'Reject'} Document</DialogTitle>
            <DialogDescription>
              {reviewStatus === 'APPROVED' 
                ? 'Are you sure you want to approve this document? This will update the user\'s KYC status.'
                : 'Please provide a reason for rejection. This will be shown to the user.'}
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <Input 
              placeholder={reviewStatus === 'REJECTED' ? "Required: Reason for rejection" : "Optional: Internal notes"} 
              value={reviewNotes}
              onChange={(e) => setReviewNotes(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReviewDialogOpen(false)}>Cancel</Button>
            <Button 
              variant={reviewStatus === 'APPROVED' ? "default" : "destructive"}
              className={reviewStatus === 'APPROVED' ? "bg-success text-success-foreground hover:bg-success/90" : ""}
              onClick={handleReviewSubmit}
              disabled={reviewMut.isPending || (reviewStatus === 'REJECTED' && !reviewNotes)}
            >
              {reviewMut.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              {reviewStatus === 'APPROVED' ? 'Confirm Approval' : 'Confirm Rejection'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

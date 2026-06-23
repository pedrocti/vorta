import { useState } from "react";
import { format } from "date-fns";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ShieldCheck, Upload, FileCheck, FileX, Clock, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { 
  useGetMe, 
  useGetKycDocuments,
  useSubmitKycDocument
} from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { EmptyState } from "@/components/shared/EmptyState";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useQueryClient } from "@tanstack/react-query";
import { getGetKycDocumentsQueryKey } from "@workspace/api-client-react";

const uploadSchema = z.object({
  documentType: z.enum(["ID_FRONT", "ID_BACK", "PROOF_OF_ADDRESS", "SELFIE"]),
  fileUrl: z.string().url("Please provide a valid file URL (simulate upload)"),
});

type UploadFormValues = z.infer<typeof uploadSchema>;

const docTypeLabels: Record<string, string> = {
  ID_FRONT: "ID Card (Front)",
  ID_BACK: "ID Card (Back)",
  PROOF_OF_ADDRESS: "Proof of Address",
  SELFIE: "Selfie",
};

export default function Kyc() {
  const queryClient = useQueryClient();
  const { data: user } = useGetMe();
  const { data: documents, isLoading } = useGetKycDocuments();
  const submitMut = useSubmitKycDocument();

  const [isUploading, setIsUploading] = useState(false);

  const form = useForm<UploadFormValues>({
    resolver: zodResolver(uploadSchema),
    defaultValues: {
      documentType: "ID_FRONT",
      fileUrl: "",
    },
  });

  const onSubmit = (data: UploadFormValues) => {
    submitMut.mutate({
      data: {
        documentType: data.documentType,
        fileUrl: data.fileUrl,
      }
    }, {
      onSuccess: () => {
        toast.success("Document submitted successfully");
        setIsUploading(false);
        form.reset();
        queryClient.invalidateQueries({ queryKey: getGetKycDocumentsQueryKey() });
      },
      onError: (err: any) => {
        toast.error(err.message || "Failed to submit document");
      }
    });
  };

  const getStatusBanner = () => {
    if (!user) return null;
    
    switch (user.kycStatus) {
      case 'APPROVED':
        return (
          <div className="bg-success/10 border border-success/20 rounded-lg p-4 flex items-start gap-4 mb-8">
            <div className="w-10 h-10 rounded-full bg-success/20 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-success" />
            </div>
            <div>
              <h3 className="text-success font-semibold">Account Fully Verified</h3>
              <p className="text-success/80 text-sm mt-1">Your identity has been verified. You have access to all Vorta features and highest transaction limits.</p>
            </div>
          </div>
        );
      case 'PENDING':
        return (
          <div className="bg-warning/10 border border-warning/20 rounded-lg p-4 flex items-start gap-4 mb-8">
            <div className="w-10 h-10 rounded-full bg-warning/20 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5 text-warning" />
            </div>
            <div>
              <h3 className="text-warning font-semibold">Verification Pending</h3>
              <p className="text-warning/80 text-sm mt-1">We are currently reviewing your submitted documents. This usually takes 1-2 business days.</p>
            </div>
          </div>
        );
      case 'REJECTED':
        return (
          <div className="bg-danger/10 border border-danger/20 rounded-lg p-4 flex items-start gap-4 mb-8">
            <div className="w-10 h-10 rounded-full bg-danger/20 flex items-center justify-center shrink-0">
              <FileX className="w-5 h-5 text-danger" />
            </div>
            <div>
              <h3 className="text-danger font-semibold">Verification Failed</h3>
              <p className="text-danger/80 text-sm mt-1">One or more of your documents were rejected. Please review the notes and resubmit.</p>
            </div>
          </div>
        );
      default:
        return (
          <div className="bg-secondary/50 border border-border/50 rounded-lg p-4 flex items-start gap-4 mb-8">
            <div className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center shrink-0 border border-border">
              <ShieldCheck className="w-5 h-5 text-muted-foreground" />
            </div>
            <div className="flex-1">
              <h3 className="text-foreground font-semibold">Identity Verification Required</h3>
              <p className="text-muted-foreground text-sm mt-1">Please submit your KYC documents to unlock full account features and remove transaction limits.</p>
            </div>
            <Button onClick={() => setIsUploading(true)} className="shrink-0">
              Start Verification
            </Button>
          </div>
        );
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <PageHeader 
        title="KYC & Limits" 
        description="Manage your identity verification and account limits."
        actions={
          !isUploading && user?.kycStatus !== 'APPROVED' && (
            <Button onClick={() => setIsUploading(true)}>
              <Upload className="w-4 h-4 mr-2" />
              Upload Document
            </Button>
          )
        }
      />

      {getStatusBanner()}

      {isUploading && (
        <Card className="bg-card/50 backdrop-blur-sm border-primary/30 shadow-[0_0_20px_rgba(0,217,255,0.1)] mb-8">
          <CardHeader>
            <CardTitle>Submit Document</CardTitle>
            <CardDescription>Upload a clear, legible photo of your document.</CardDescription>
          </CardHeader>
          <CardContent>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField
                  control={form.control}
                  name="documentType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Document Type</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger className="bg-background/50">
                            <SelectValue placeholder="Select type" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="ID_FRONT">ID Card (Front)</SelectItem>
                          <SelectItem value="ID_BACK">ID Card (Back)</SelectItem>
                          <SelectItem value="PROOF_OF_ADDRESS">Proof of Address</SelectItem>
                          <SelectItem value="SELFIE">Selfie Verification</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                
                <FormField
                  control={form.control}
                  name="fileUrl"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>File URL (Simulation)</FormLabel>
                      <FormControl>
                        <Input placeholder="https://example.com/id.jpg" className="bg-background/50" {...field} />
                      </FormControl>
                      <p className="text-xs text-muted-foreground mt-1">In a real app, this would be a file upload widget.</p>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="flex gap-2 pt-2">
                  <Button type="submit" disabled={submitMut.isPending}>
                    {submitMut.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Upload className="w-4 h-4 mr-2" />}
                    Submit Document
                  </Button>
                  <Button type="button" variant="ghost" onClick={() => setIsUploading(false)} disabled={submitMut.isPending}>
                    Cancel
                  </Button>
                </div>
              </form>
            </Form>
          </CardContent>
        </Card>
      )}

      <h3 className="text-lg font-semibold tracking-tight mb-4 mt-8">Submitted Documents</h3>
      
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Skeleton className="h-32 rounded-xl" />
          <Skeleton className="h-32 rounded-xl" />
        </div>
      ) : documents?.length === 0 ? (
        <EmptyState 
          icon={FileCheck}
          title="No documents yet"
          description="You haven't submitted any verification documents."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {documents?.map((doc) => (
            <Card key={doc.id} className="bg-card/30 border-border/50 overflow-hidden">
              <div className="flex">
                <div className="w-24 bg-secondary flex items-center justify-center border-r border-border/50 p-2">
                  <FileCheck className="w-8 h-8 text-muted-foreground" />
                </div>
                <div className="p-4 flex-1">
                  <div className="flex justify-between items-start mb-2">
                    <h4 className="font-medium text-sm">{docTypeLabels[doc.documentType]}</h4>
                    <StatusBadge status={doc.status} className="h-5 px-1.5 text-[10px]" />
                  </div>
                  <p className="text-xs text-muted-foreground mb-1">
                    Submitted: {format(new Date(doc.createdAt), "MMM d, yyyy")}
                  </p>
                  {doc.reviewNotes && (
                    <p className="text-xs text-danger mt-2 bg-danger/10 p-2 rounded border border-danger/20">
                      Note: {doc.reviewNotes}
                    </p>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

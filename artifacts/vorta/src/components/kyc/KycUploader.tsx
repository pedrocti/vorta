import { useState, useRef, useEffect, DragEvent, ChangeEvent } from "react";
import { UploadCloud, FileText, ImageIcon, X, Check, AlertCircle, Loader2, Eye, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { uploadKycDocument, fetchKycFileAsBlobUrl, type KycDocumentType, type UploadResult, type UploadHandle } from "@/lib/kyc-upload-client";
import { useDeleteKycDocument, getGetKycDocumentsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import type { KycDocument } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const ACCEPTED = "application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif";
const MAX_SIZE_MB = 10;

const DOC_LABELS: Record<KycDocumentType, { title: string; hint: string }> = {
  ID_FRONT: { title: "ID (front)", hint: "Government-issued ID, front side" },
  ID_BACK: { title: "ID (back)", hint: "Government-issued ID, back side" },
  PROOF_OF_ADDRESS: { title: "Proof of address", hint: "Utility bill, bank statement, or lease (last 3 months)" },
  SELFIE: { title: "Selfie", hint: "Clear photo of your face holding your ID" },
};

interface KycUploaderProps {
  documentType: KycDocumentType;
  existing: KycDocument | null | undefined;
  onUploaded?: (doc: UploadResult) => void;
}

export function KycUploader({ documentType, existing, onUploaded }: KycUploaderProps) {
  const queryClient = useQueryClient();
  const deleteMut = useDeleteKycDocument();
  const inputRef = useRef<HTMLInputElement>(null);

  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [handle, setHandle] = useState<UploadHandle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  const label = DOC_LABELS[documentType];
  const canReupload = existing?.status === "REJECTED" || existing?.status === "PENDING";
  const isApproved = existing?.status === "APPROVED";
  const isRejected = existing?.status === "REJECTED";
  const isPending = existing?.status === "PENDING";

  const refresh = () => queryClient.invalidateQueries({ queryKey: getGetKycDocumentsQueryKey() });

  const validateFile = (file: File): string | null => {
    if (!ACCEPTED.split(",").includes(file.type)) {
      return "Unsupported file type. Use PDF, JPG, PNG, WebP, or HEIC.";
    }
    if (file.size > MAX_SIZE_MB * 1024 * 1024) {
      return `File exceeds ${MAX_SIZE_MB} MB.`;
    }
    return null;
  };

  const doUpload = async (file: File) => {
    setError(null);
    const validationError = validateFile(file);
    if (validationError) {
      setError(validationError);
      return;
    }

    // If replacing an existing PENDING or REJECTED doc, delete it first
    if (canReupload && existing) {
      try {
        await new Promise<void>((resolve, reject) => {
          deleteMut.mutate(
            { id: existing.id },
            {
              onSuccess: () => resolve(),
              onError: (err: unknown) => reject(err),
            },
          );
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to remove previous document");
        return;
      }
    }

    setUploading(true);
    setUploadProgress(0);

    const uploadHandle = uploadKycDocument(documentType, file, {
      onProgress: (pct) => setUploadProgress(pct),
    });
    setHandle(uploadHandle);

    try {
      const result = await uploadHandle.promise;
      toast.success(`${label.title} uploaded`);
      refresh();
      onUploaded?.(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Upload failed";
      setError(message);
      toast.error(message);
    } finally {
      setUploading(false);
      setUploadProgress(0);
      setHandle(null);
    }
  };

  const handleFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) doUpload(file);
    e.target.value = ""; // allow reselecting same file
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) doUpload(file);
  };

  const handleCancelUpload = () => {
    handle?.abort();
  };

  return (
    <>
      <Card className="bg-card/50 backdrop-blur-sm border-border/50">
        <CardContent className="p-4">
          <div className="flex items-start justify-between mb-3">
            <div>
              <div className="text-sm font-semibold tracking-tight">{label.title}</div>
              <div className="text-xs text-muted-foreground mt-0.5">{label.hint}</div>
            </div>
            <StatusPill status={existing?.status ?? null} />
          </div>

          {/* Existing doc view */}
          {existing && !uploading && (
            <div className="rounded-lg border border-border/60 bg-secondary/20 p-3 mb-3">
              <div className="flex items-start gap-2.5">
                <FileIcon contentType={existing.contentType} />
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-medium truncate">{existing.originalFilename}</div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">
                    {(existing.fileSize / 1024).toFixed(0)} KB · uploaded {new Date(existing.createdAt).toLocaleDateString()}
                  </div>
                  {isRejected && existing.reviewNotes && (
                    <div className="text-[11px] text-danger mt-1.5 flex items-start gap-1">
                      <AlertCircle className="w-3 h-3 shrink-0 mt-0.5" />
                      <span>{existing.reviewNotes}</span>
                    </div>
                  )}
                </div>
                <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={() => setPreviewOpen(true)} title="Preview">
                  <Eye className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          )}

          {/* Upload in progress */}
          {uploading && (
            <div className="rounded-lg border border-primary/40 bg-primary/5 p-3 mb-3">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
                  <span className="text-xs font-medium">Uploading… {uploadProgress}%</span>
                </div>
                <Button variant="ghost" size="icon" className="h-6 w-6" onClick={handleCancelUpload}>
                  <X className="w-3 h-3" />
                </Button>
              </div>
              <div className="h-1 bg-secondary/60 rounded-full overflow-hidden">
                <div className="h-full bg-primary transition-all duration-200" style={{ width: `${uploadProgress}%` }} />
              </div>
            </div>
          )}

          {/* Dropzone (hidden if approved) */}
          {!isApproved && !uploading && (
            <div
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              onClick={() => inputRef.current?.click()}
              className={cn(
                "rounded-lg border-2 border-dashed p-6 text-center cursor-pointer transition-all",
                dragOver
                  ? "border-primary bg-primary/5"
                  : "border-border/60 hover:border-border hover:bg-secondary/10",
              )}
            >
              <UploadCloud className={cn("w-6 h-6 mx-auto mb-2", dragOver ? "text-primary" : "text-muted-foreground")} />
              <div className="text-xs font-medium mb-0.5">
                {existing ? "Replace document" : "Drop file or click to upload"}
              </div>
              <div className="text-[10px] text-muted-foreground">
                PDF, JPG, PNG, WebP, HEIC · Max {MAX_SIZE_MB} MB
              </div>
              <input
                ref={inputRef}
                type="file"
                accept={ACCEPTED}
                onChange={handleFileSelect}
                className="hidden"
              />
            </div>
          )}

          {isApproved && (
            <div className="rounded-lg border border-success/30 bg-success/5 p-3 flex items-center gap-2 text-xs text-foreground/85">
              <Check className="w-3.5 h-3.5 text-success shrink-0" />
              <span>This document has been approved. Contact support to update.</span>
            </div>
          )}

          {error && (
            <div className="mt-2 flex items-start gap-1.5 text-xs text-danger">
              <AlertCircle className="w-3 h-3 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </CardContent>
      </Card>

      {existing && <PreviewDialog open={previewOpen} onClose={() => setPreviewOpen(false)} doc={existing} />}
    </>
  );
}

function StatusPill({ status }: { status: "PENDING" | "APPROVED" | "REJECTED" | null }) {
  if (!status) return null;
  const config = {
    PENDING: { label: "Under review", cls: "bg-warning/10 border-warning/30 text-warning" },
    APPROVED: { label: "Approved", cls: "bg-success/10 border-success/30 text-success" },
    REJECTED: { label: "Rejected", cls: "bg-danger/10 border-danger/30 text-danger" },
  }[status];
  return (
    <span className={cn(
      "inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.1em] px-2 py-0.5 rounded-full border",
      config.cls,
    )}>
      {config.label}
    </span>
  );
}

function FileIcon({ contentType }: { contentType: string }) {
  const isImage = contentType.startsWith("image/");
  return (
    <div className="w-8 h-8 rounded-md bg-secondary/50 border border-border/50 flex items-center justify-center shrink-0">
      {isImage ? <ImageIcon className="w-3.5 h-3.5 text-muted-foreground" /> : <FileText className="w-3.5 h-3.5 text-muted-foreground" />}
    </div>
  );
}

function PreviewDialog({ open, onClose, doc }: { open: boolean; onClose: () => void; doc: KycDocument }) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    setLoadError(null);
    fetchKycFileAsBlobUrl(doc.id)
      .then(setBlobUrl)
      .catch((err) => setLoadError(err instanceof Error ? err.message : "Failed to load"))
      .finally(() => setLoading(false));

    return () => {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, doc.id]);

  if (!open) return null;

  const isImage = doc.contentType.startsWith("image/");

  return (
    <div className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-card border border-border/60 rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between p-4 border-b border-border/50">
          <div className="min-w-0">
            <div className="text-sm font-semibold truncate">{doc.originalFilename}</div>
            <div className="text-[11px] text-muted-foreground">{doc.contentType} · {(doc.fileSize / 1024).toFixed(0)} KB</div>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="w-4 h-4" />
          </Button>
        </div>
        <div className="flex-1 overflow-auto p-4 flex items-center justify-center bg-secondary/20">
          {loading && <Skeleton className="w-full h-96 rounded-lg" />}
          {loadError && (
            <div className="text-sm text-danger flex items-center gap-2">
              <AlertCircle className="w-4 h-4" />
              {loadError}
            </div>
          )}
          {blobUrl && !loading && !loadError && (
            isImage
              ? <img src={blobUrl} alt={doc.originalFilename} className="max-w-full max-h-[70vh] rounded-lg" />
              : <iframe src={blobUrl} title={doc.originalFilename} className="w-full h-[70vh] rounded-lg bg-white" />
          )}
        </div>
      </div>
    </div>
  );
}

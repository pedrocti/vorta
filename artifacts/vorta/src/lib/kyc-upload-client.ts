// Custom multipart uploader for KYC documents.
// Orval's generated hook can't send FormData; this hand-written fetch does.

const TOKEN_KEY = "vorta_token";

export type KycDocumentType = "ID_FRONT" | "ID_BACK" | "PROOF_OF_ADDRESS" | "SELFIE";

export interface UploadResult {
  id: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  documentType: KycDocumentType;
  originalFilename: string;
  contentType: string;
  fileSize: number;
  fileUrl: string;
  createdAt: string;
}

export interface UploadOptions {
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}

export interface UploadHandle {
  promise: Promise<UploadResult>;
  abort: () => void;
}

/**
 * Uploads a KYC document via multipart/form-data.
 * Uses XHR (not fetch) so we can report upload progress.
 */
export function uploadKycDocument(
  documentType: KycDocumentType,
  file: File,
  options?: UploadOptions,
): UploadHandle {
  const xhr = new XMLHttpRequest();
  const token = typeof window !== "undefined" ? localStorage.getItem(TOKEN_KEY) : null;

  const promise = new Promise<UploadResult>((resolve, reject) => {
    xhr.open("POST", "/api/kyc/documents");
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);

    if (options?.onProgress) {
      xhr.upload.addEventListener("progress", (e) => {
        if (e.lengthComputable) {
          const percent = Math.round((e.loaded / e.total) * 100);
          options.onProgress!(percent);
        }
      });
    }

    xhr.addEventListener("load", () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const parsed = JSON.parse(xhr.responseText) as UploadResult;
          resolve(parsed);
        } catch {
          reject(new Error("Upload succeeded but response was not valid JSON"));
        }
      } else {
        let message = `Upload failed (HTTP ${xhr.status})`;
        try {
          const parsed = JSON.parse(xhr.responseText);
          if (parsed.error) message = parsed.error;
        } catch { /* ignore parse errors on error responses */ }
        reject(new Error(message));
      }
    });

    xhr.addEventListener("error", () => reject(new Error("Network error during upload")));
    xhr.addEventListener("abort", () => reject(new Error("Upload aborted")));

    if (options?.signal) {
      options.signal.addEventListener("abort", () => xhr.abort());
    }

    const formData = new FormData();
    formData.append("documentType", documentType);
    formData.append("file", file);
    xhr.send(formData);
  });

  return { promise, abort: () => xhr.abort() };
}

/**
 * Returns a URL the browser can hit to view or download the file bytes.
 * The endpoint enforces owner-or-admin auth via the same JWT the app uses.
 */
export function kycFileUrl(documentId: string): string {
  return `/api/kyc/documents/${encodeURIComponent(documentId)}/file`;
}

/**
 * Fetch the file as a blob URL for inline display (images, PDFs).
 * Necessary because the backend requires an Authorization header,
 * so <img src="/api/..."> won't work directly.
 */
export async function fetchKycFileAsBlobUrl(documentId: string): Promise<string> {
  const token = typeof window !== "undefined" ? localStorage.getItem(TOKEN_KEY) : null;
  const response = await fetch(kycFileUrl(documentId), {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    throw new Error(`Failed to load file (HTTP ${response.status})`);
  }
  const blob = await response.blob();
  return URL.createObjectURL(blob);
}

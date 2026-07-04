// COMPLIANCE: This is a STUB. Production launch requires integration with a
// real sanctions-screening provider (e.g. ComplyAdvantage, Chainalysis KYT,
// Sumsub, Refinitiv World-Check, Persona, Trulioo, Onfido). Swap this file.

export type ScreeningResult = "PASS" | "REVIEW" | "FAIL";

export interface ScreeningRequest {
  fullName: string;
  dateOfBirth?: string | null;
  nationality?: string | null;
  countryOfResidence?: string | null;
}

export interface ScreeningResponse {
  result: ScreeningResult;
  notes: string;
  performedAt: Date;
}

/**
 * Stub sanctions/PEP screening. Always returns PASS with a warning note.
 * REPLACE before production.
 */
export async function screenSanctions(req: ScreeningRequest): Promise<ScreeningResponse> {
  return {
    result: "PASS",
    notes: "COMPLIANCE STUB — replace with real sanctions screening service before production launch. No actual OFAC/UN/EU/UK-HMT check performed.",
    performedAt: new Date(),
  };
}

// ═══════════════════════════════════════════════
// Shared types for the SignDex wizard (Word)
// ═══════════════════════════════════════════════

export interface ISignDexSelectedFile {
  id: string;
  name: string;
  size: string;
  pageCount: string;
  library: string;
  currentVersion: string;
  sender: string;
  previewUrl?: string;
  fileRef?: string;
  siteUrl?: string;
}

export interface ISignDexRecipient {
  id: string;
  fullName: string;
  email: string;
  role: string; // 'NeedsToSign' | 'NeedsToApprove' | 'ReceivesACopy'
  kind?: "individual" | "group";
  groupId?: string;
  groupName?: string;
  memberCount?: number;
  quorum?: number;
}

export interface IPlacedField {
  id: string;
  type: "signature" | "initial" | "name" | "text" | "dateSigned" | "cfr11";
  recipientId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  page: number;
  /**
   * Index of the selected file (0-based) this field belongs to.
   * Enables per-document fields so switching PDFs no longer clears them.
   */
  fileIndex: number;
}

export interface IPageThumbnail {
  pageNumber: number;
  dataUrl: string;
}

export type SignOrderMode = "in_order" | "at_same_time";

export type SigningMode = "standard" | "cfr11";

/** Organisation group (from SignDexApiService.getOrganisationGroups). */
export interface ISignDexGroup {
  id: string;
  name: string;
  memberCount: number;
}

/** Billing credit (from SignDexApiService.getBillingCredits). */
export interface ISignDexCredit {
  caProviderId: string | number;
  providerCode: string;
  providerName: string;
  creditType: string;
  available: number;
}

export const MAX_RECIPIENTS = 10;
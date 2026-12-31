// import { Log } from '@microsoft/sp-core-library';

const LOG_SOURCE: string = 'SignDexApiService';

//const API_BASE_URL: string = 'https://dev.signdex.io';
const API_BASE_URL: string = '/api';

// ═══════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════

export interface ISignDexUser {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  roles: string[];
  disabled: boolean;
  identityProvider: string;
  createdAt: string;
  updatedAt: string;
  lastSignedInAt: string;
  [key: string]: unknown;
}

export interface ISignDexOrganisation {
  id: string;
  name: string;
  [key: string]: unknown;
}

// 👇 NEW (from the SharePoint project)
export interface ISignDexCredit {
  creditType: string;
  caProviderId: string;
  providerCode: string; // e.g., "NAMIRIAL"
  providerName: string; // e.g., "Namirial"
  available: number;
}

export interface ISignDexRecipientPayload {
  ref: string;
  email: string;
  name: string;
  role: 'SIGNER' | 'APPROVER' | 'VIEWER';
  signingOrder: number;
  group: string;
  authType: string;
}

export interface ISignDexFieldPayload {
  recipientRef: string;
  type: string;
  page: number;
  positionX: number;
  positionY: number;
  width: number;
  height: number;
  /** 0-based index of the file in the envelope's files[] array. */
  documentFileIndex?: number;
}

export interface ISignDexWorkflowPayload {
  routingOrder: number;
  groupId: string;
  quorum: number;
  description: string;
}

export interface ISignDexSendRequest {
  /** SharePoint server-relative path to the PDF */
  fileRef: string;
  /** Site URL used to resolve the fileRef */
  siteUrl: string;
  /** File name to preserve */
  fileName: string;
  /** Document title */
  title: string;
  /** Recipients */
  recipients: ISignDexRecipientPayload[];
  /** Placed fields */
  fields: ISignDexFieldPayload[];
  /** Workflow routing groups */
  workflow: ISignDexWorkflowPayload[];
  /** Email subject */
  subject: string;
  /** Email body */
  message: string;
  /** ISO date for expiry */
  expiresAt: string;
  /** CA provider code */
  caCode: 'INTERNAL' | 'TRUSTGATE' | 'NAMIRIAL';
}

// ═══════════════════════════════════════════════
// ENVELOPE (multi-file) — one request, many PDFs
// ═══════════════════════════════════════════════

export interface ISignDexEnvelopeFile {
  fileRef: string;
  siteUrl: string;
  fileName: string;
}

export interface ISignDexEnvelopeRequest {
  files: ISignDexEnvelopeFile[];
  title: string;
  subject: string;
  message: string;
  expiresAt: string;
  // 👇 CHANGED: was 'INTERNAL' | 'TRUSTGATE' | 'NAMIRIAL'.
  // The wizard now sends the provider code chosen on the "signature type" cards
  // ("INTERNAL" or credit.providerCode from the billing API), which is a plain string.
  caCode: string;
  recipients: ISignDexRecipientPayload[];
  fields: ISignDexFieldPayload[];
  workflow: ISignDexWorkflowPayload[];
  signbackUrl?: string;
  signbackEvents?: string[];
}

export interface ISignDexSendResponse {
  status: string;
  document: {
    id: string;
    title: string;
    status: string;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

// ═══════════════════════════════════════════════
// DOCUMENTS LIST + DETAIL (Phase 3 — Signature Status)
// ═══════════════════════════════════════════════

export type ISignDexDocumentStatus =
  | 'DRAFT'
  | 'PENDING'
  | 'COMPLETED'
  | 'REJECTED'
  | 'VOIDED';

export type ISignDexDocumentFilter =
  | 'action_required'
  | 'waiting'
  | 'sent'
  | 'completed';

export type ISignDexDocumentSort =
  | 'status'
  | 'lastUpdated'
  | 'createdAt'
  | 'createdBy';

export interface ISignDexDocumentListItem {
  id: string;
  title: string;
  status: ISignDexDocumentStatus;
  userId: string;
  teamId: string | null;
  caCode: string;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface ISignDexDocumentsResponse {
  data: ISignDexDocumentListItem[];
  total: number;
  page: number;
  perPage: number;
  totalPages: number;
}

export interface ISignDexDocumentRecipient {
  id: string;
  email: string;
  name: string;
  role: 'SIGNER' | 'APPROVER' | 'VIEWER';
  signingOrder: number;
  signingStatus: string;
  signedAt: string | null;
  token: string;
}

export interface ISignDexDocumentDetail {
  id: string;
  title: string;
  status: ISignDexDocumentStatus;
  userId: string;
  teamId: string | null;
  caCode: string;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  recipients: ISignDexDocumentRecipient[];
  [key: string]: unknown;
}

export interface ISignDexGetDocumentsParams {
  page?: number;
  perPage?: number;
  filter?: ISignDexDocumentFilter;
  status?: ISignDexDocumentStatus;
  search?: string;
  sort?: ISignDexDocumentSort;
  order?: 'asc' | 'desc';
}

// 👇 NEW (from the SharePoint project)
export interface ISignDexGroupMember {
  id: string;
  name: string;
  email: string;
}

export interface ISignDexGroup {
  id: string;
  name: string;
  memberCount: number;
  members: ISignDexGroupMember[];
}

/**
 * Thrown when the SignDex API returns 401 (session expired / invalid credentials).
 * Callers can catch this specific type to re-open the login dialog without
 * treating every API error as an auth failure.
 */
export class SignDexAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SignDexAuthError';
  }
}

// ═══════════════════════════════════════════════
// SERVICE
// ═══════════════════════════════════════════════
export class SignDexApiService {

  // ─────────────────────────────────────────────
  // LOGIN
  // ─────────────────────────────────────────────

  public static async login(
    email: string,
    password: string
  ): Promise<ISignDexUser> {

    const url = `${API_BASE_URL}/app/v1/users/me`;
    const authHeader = 'Basic ' + this._toBase64(`${email}:${password}`);

    console.log(LOG_SOURCE, `GET ${url} (Basic auth)`);

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'GET',
        credentials: 'omit',
        headers: {
          'Authorization': authHeader,
          'Accept': 'application/json'
        }
      });
    } catch (networkError) {
      console.error(LOG_SOURCE, networkError as Error);
      throw new Error(
        'Cannot reach SignDex. Please check your internet connection or try again later.'
      );
    }

    if (response.status === 401) {
  throw new SignDexAuthError('Invalid email or password. Please try again.');
}
    if (response.status === 403) {
      throw new Error('Your account does not have permission to sign in.');
    }
    if (response.status === 429) {
      throw new Error('Too many login attempts. Please try again in a few minutes.');
    }

    if (!response.ok) {
      let errorMessage: string = `Login failed (error ${response.status}).`;
      try {
        const errBody = await response.json();
        if (errBody?.message) errorMessage = errBody.message;
      } catch {
        // ignore
      }
      throw new Error(errorMessage);
    }

    const user: ISignDexUser = await response.json();
    console.log(LOG_SOURCE, `Login successful for ${user.email}`);
    return user;
  }

  // ─────────────────────────────────────────────
  // ORGANISATION
  // ─────────────────────────────────────────────

  /**
   * Fetches the first organisation the current user belongs to.
   * Endpoint: GET /app/v1/organisations
   * Response: array of organisations — we return the first one.
   */
  public static async getOrganisation(): Promise<ISignDexOrganisation> {
    const auth = this.getAuthorizationHeader();
    if (!auth) throw new Error('Not authenticated. Please sign in first.');

    const url = `${API_BASE_URL}/app/v1/organisations`;

    console.log(LOG_SOURCE, `GET ${url}`);

    const response = await fetch(url, {
      method: 'GET',
      credentials: 'omit',
      headers: {
        'Authorization': auth,
        'Accept': 'application/json'
      }
    });

    if (response.status === 401) {
  throw new SignDexAuthError('Session expired. Please sign in again.');
}
    if (!response.ok) {
      throw new Error(`Failed to load organisation (error ${response.status}).`);
    }

    const data = await response.json();

    // The endpoint returns an array of organisations — take the first.
    const organisations: ISignDexOrganisation[] = Array.isArray(data)
      ? data
      : (data?.data || data?.organisations || []);

    if (!organisations || organisations.length === 0) {
      throw new Error('No organisation found for this account.');
    }

    const org = organisations[0];
    console.log(LOG_SOURCE, `Organisation loaded: ${org.id}`);
    return org;
  }

  // ─────────────────────────────────────────────
  // BILLING CREDITS (NEW)
  // ─────────────────────────────────────────────

  /**
   * GET /app/v1/billing/credits
   * Returns the credit balances per CA provider. Returns [] on any failure so the
   * wizard simply shows the built-in "SignDex ID" card only.
   */
  public static async getBillingCredits(): Promise<ISignDexCredit[]> {
    const auth = this.getAuthorizationHeader();
    if (!auth) return [];

    const url = `${API_BASE_URL}/app/v1/billing/credits`;

    try {
      const response = await fetch(url, {
        method: 'GET',
        credentials: 'omit',
        headers: {
          'Authorization': auth,
          'Accept': 'application/json'
        }
      });

      if (!response.ok) return [];

      const json = await response.json();

      // Response shape: { data: { balances: [...] } }
      if (json && json.data && Array.isArray(json.data.balances)) {
        return json.data.balances;
      }

      return [];
    } catch (err) {
      console.error(LOG_SOURCE, 'Failed to fetch credits', err);
      return [];
    }
  }

  // ─────────────────────────────────────────────
  // CURRENT USER (NEW)
  // ─────────────────────────────────────────────

  /**
   * Email of the signed-in user. Used as the placeholder address for group
   * recipients when an envelope is built.
   * Reads the stored user first, then the stored login credentials.
   */
  public static getCurrentUserEmail(): string {
    try {
      const storedUser = localStorage.getItem('signdex_user');
      if (storedUser) {
        const user = JSON.parse(storedUser) as ISignDexUser;
        if (user && user.email) return user.email;
      }

      const storedCreds = localStorage.getItem('signdex_credentials');
      if (storedCreds) {
        const creds = JSON.parse(storedCreds) as { email?: string };
        if (creds && creds.email) return creds.email;
      }

      return 'unknown@signdex.io';
    } catch {
      return 'unknown@signdex.io';
    }
  }

  // ─────────────────────────────────────────────
  // SEND DOCUMENT
  // ─────────────────────────────────────────────

  /**
   * Sends a document for signature.
   *
   * POST /app/v1/external/documents/send
   * Headers: Authorization + X-Org-Id
   * Body: multipart/form-data with 'file' + JSON-stringified fields
   */
  public static async sendDocument(
    request: ISignDexSendRequest
  ): Promise<ISignDexSendResponse> {

    const auth = this.getAuthorizationHeader();
    if (!auth) throw new Error('Not authenticated. Please sign in first.');

    const orgId = this.getOrganisationId();
    if (!orgId) {
      throw new Error(
        'Organisation not found. Please sign out and sign in again.'
      );
    }

    // ─── Step 1: Download the PDF from SharePoint ───
    const downloadUrl = `${request.siteUrl}${request.fileRef}`;
    console.log(LOG_SOURCE, `Downloading PDF: ${downloadUrl}`);

    let fileBlob: Blob;
    try {
      const fileResp = await fetch(downloadUrl, {
        method: 'GET',
        credentials: 'same-origin',
        headers: { 'Accept': 'application/pdf,*/*' }
      });

      if (!fileResp.ok) {
        throw new Error(
          `Failed to download document from SharePoint (${fileResp.status}).`
        );
      }

      fileBlob = await fileResp.blob();
    } catch (err) {
      console.error(LOG_SOURCE, err as Error);
      throw new Error(
        'Unable to read the selected document from SharePoint. Please try again.'
      );
    }

    // ─── Step 2: Build multipart/form-data ───
    const formData = new FormData();
    formData.append('file', fileBlob, request.fileName);
    formData.append('title', request.title);
    formData.append('recipients', JSON.stringify(request.recipients));
    formData.append('fields', JSON.stringify(request.fields));
    formData.append('workflow', JSON.stringify(request.workflow));
    formData.append('subject', request.subject);
    formData.append('message', request.message);
    formData.append('expiresAt', request.expiresAt);
    formData.append('caCode', request.caCode);
    formData.append('isEmailSend', 'true');
    formData.append('workflowProgress', 'false');

    // ─── Step 3: POST to SignDex ───
    const url = `${API_BASE_URL}/app/v1/external/documents/send`;
    console.log(LOG_SOURCE, `POST ${url} (orgId=${orgId})`);

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        credentials: 'omit',
        headers: {
          'Authorization': auth,
          'X-Org-Id': orgId,
          'Accept': 'application/json'
          // ⚠️ Do NOT set Content-Type — fetch sets multipart boundary
        },
        body: formData
      });
    } catch (networkError) {
      console.error(LOG_SOURCE, networkError as Error);
      throw new Error(
        'Cannot reach SignDex. Please check your internet connection and try again.'
      );
    }

    // ─── Step 4: Handle error responses ───
    if (!response.ok) {
      let errorMessage = `Failed to send document (error ${response.status}).`;
      let errorCode = '';

      try {
        const errBody = await response.json();
        errorCode = errBody?.code || '';
        if (errBody?.message) errorMessage = errBody.message;
        else if (errBody?.error) errorMessage = errBody.error;
      } catch {
        // body wasn't JSON
        if (response.status === 401) {
  throw new SignDexAuthError('Session expired. Please sign in again.');
}
      }

      if (errorCode === 'SIGNED_PDF_NOT_ALLOWED') {
        throw new Error(
          'This document is already signed. Please select an unsigned PDF.'
        );
      }

      console.error(LOG_SOURCE, new Error(`${errorCode}: ${errorMessage}`));
      throw new Error(errorMessage);
    }

    // ─── Step 5: Success ───
    const data: ISignDexSendResponse = await response.json();
    console.log(LOG_SOURCE, `Document sent. ID: ${data?.document?.id}`);
    return data;
  }

  /**
 * Sends a single envelope containing one or more PDF files.
 * All files share one recipients list, one workflow, and one expiry.
 * Each field carries a documentFileIndex pointing at the file it belongs to.
 *
 * POST /app/v1/external/documents/send
 */
public static async sendEnvelope(
  request: ISignDexEnvelopeRequest
): Promise<ISignDexSendResponse> {

  const auth = this.getAuthorizationHeader();
  if (!auth) throw new Error('Not authenticated. Please sign in first.');

  const orgId = this.getOrganisationId();
  if (!orgId) {
    throw new Error(
      'Organisation not found. Please sign out and sign in again.'
    );
  }

  if (!request.files || request.files.length === 0) {
    throw new Error('No files to send.');
  }

  // ─── Step 1: Get every file ───
  const fileBlobs: Blob[] = [];
  for (const file of request.files) {
    // 👇 CHECK: If it's a Word document (no fileRef), use the Base64 PDF from localStorage
    if (!file.fileRef) {
      console.log(LOG_SOURCE, `Using Base64 PDF for Word document: ${file.fileName}`);
      const base64Data = localStorage.getItem("pdfBlobBase64");
      if (!base64Data) {
        throw new Error("No PDF data found for the Word document.");
      }
      // Convert Base64 to Blob
      const b64 = base64Data.split(",")[1] || "";
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      fileBlobs.push(new Blob([bytes], { type: "application/pdf" }));
      continue; // Skip the SharePoint download logic
    }

    // Existing SharePoint download logic
    const siteUrl = file.siteUrl.replace(/\/+$/, "");
    const siteRelative = file.siteUrl.replace(/^https?:\/\/[^/]+/, "");

    let relativePath = file.fileRef;
    if (siteRelative && relativePath.startsWith(siteRelative)) {
      relativePath = relativePath.substring(siteRelative.length);
    } else {
      relativePath = relativePath.replace(/^\/sites\/[^/]+/, "");
    }

    const suffix = relativePath.startsWith("/") ? relativePath : `/${relativePath}`;
    const downloadUrl = `${siteUrl}${suffix}`;
    console.log(LOG_SOURCE, `Downloading PDF: ${downloadUrl}`);

    try {
      const fileResp = await fetch(downloadUrl, {
        method: 'GET',
        credentials: 'same-origin',
        headers: { 'Accept': 'application/pdf,*/*' }
      });

      if (!fileResp.ok) {
        throw new Error(
          `Failed to download "${file.fileName}" from SharePoint (${fileResp.status}).`
        );
      }

      fileBlobs.push(await fileResp.blob());
    } catch (err) {
      console.error(LOG_SOURCE, err as Error);
      throw new Error(
        `Unable to read "${file.fileName}" from SharePoint. Please try again.`
      );
    }
  }

  // ─── Step 2: Build multipart/form-data ───
  const formData = new FormData();

  // Multiple files under the same 'files' key, in selection order.
  for (let i = 0; i < request.files.length; i++) {
    formData.append('files', fileBlobs[i], request.files[i].fileName);
  }

  formData.append('title', request.title);
  formData.append('recipients', JSON.stringify(request.recipients));
  formData.append('fields', JSON.stringify(request.fields));
  formData.append('workflow', JSON.stringify(request.workflow));
  formData.append('subject', request.subject);
  formData.append('message', request.message);
  formData.append('expiresAt', request.expiresAt);
  formData.append('caCode', request.caCode);
  formData.append('isEmailSend', 'true');
  formData.append('workflowProgress', 'false');

  if (request.signbackUrl) {
    formData.append('signbackUrl', request.signbackUrl);
  }
  if (request.signbackEvents && request.signbackEvents.length > 0) {
    formData.append('signbackEvents', JSON.stringify(request.signbackEvents));
  }

  // ─── Step 3: POST to SignDex ───
  const url = `${API_BASE_URL}/app/v1/external/documents/send`;
  console.log(LOG_SOURCE, `POST ${url} (orgId=${orgId}, files=${request.files.length})`);

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      credentials: 'omit',
      headers: {
        'Authorization': auth,
        'X-Org-Id': orgId,
        'Accept': 'application/json'
        // ⚠️ Do NOT set Content-Type — fetch sets multipart boundary
      },
      body: formData
    });
  } catch (networkError) {
    console.error(LOG_SOURCE, networkError as Error);
    throw new Error(
      'Cannot reach SignDex. Please check your internet connection and try again.'
    );
  }

  // ─── Step 4: Handle error responses ───
  if (!response.ok) {
    if (response.status === 401) {
      throw new SignDexAuthError('Session expired. Please sign in again.');
    }

    let errorMessage = `Failed to send document (error ${response.status}).`;
    let errorCode = '';

    try {
      const errBody = await response.json();
      errorCode = errBody?.code || '';
      if (errBody?.message) errorMessage = errBody.message;
      else if (errBody?.error) errorMessage = errBody.error;
    } catch {
      // body wasn't JSON
    }

    if (errorCode === 'SIGNED_PDF_NOT_ALLOWED') {
      throw new Error(
        'One of the selected documents is already signed. Please select unsigned PDFs only.'
      );
    }

    console.error(LOG_SOURCE, new Error(`${errorCode}: ${errorMessage}`));
    throw new Error(errorMessage);
  }

  // ─── Step 5: Success ───
  const data: ISignDexSendResponse = await response.json();
  console.log(LOG_SOURCE, `Envelope sent. Document ID: ${data?.document?.id}`);
  return data;
}

  // ═══════════════════════════════════════════════
  // DOCUMENTS LIST
  // ═══════════════════════════════════════════════

  /**
   * GET /app/v1/documents
   * Returns a paginated list of the documents the current user can see.
   * All query params are optional and can be combined.
   */
  public static async getDocuments(
    params: ISignDexGetDocumentsParams = {},
  ): Promise<ISignDexDocumentsResponse> {
    const auth = this.getAuthorizationHeader();
    if (!auth) throw new Error('Not authenticated. Please sign in first.');

    const orgId = this.getOrganisationId();
    if (!orgId) {
      throw new Error(
        'Organisation not found. Please sign out and sign in again.',
      );
    }

    // Build query string from the supplied params
    const qs = new URLSearchParams();
    if (params.page !== undefined) qs.set('page', String(params.page));
    if (params.perPage !== undefined) qs.set('perPage', String(params.perPage));
    if (params.filter) qs.set('filter', params.filter);
    if (params.status) qs.set('status', params.status);
    if (params.search && params.search.trim()) {
      qs.set('search', params.search.trim());
    }
    if (params.sort) qs.set('sort', params.sort);
    if (params.order) qs.set('order', params.order);

    const url =
      `${API_BASE_URL}/app/v1/documents` +
      (qs.toString() ? `?${qs.toString()}` : '');

    console.log(LOG_SOURCE, `GET ${url}`);

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'GET',
        credentials: 'omit',
        headers: {
          Authorization: auth,
          'X-Org-Id': orgId,
          Accept: 'application/json',
        },
      });
    } catch (networkError) {
      console.error(LOG_SOURCE, networkError as Error);
      throw new Error(
        'Cannot reach SignDex. Please check your internet connection and try again.',
      );
    }

    if (response.status === 401) {
      throw new SignDexAuthError('Session expired. Please sign in again.');
    }
    if (!response.ok) {
      let errorMessage = `Failed to load documents (error ${response.status}).`;
      try {
        const errBody = await response.json();
        if (errBody?.message) errorMessage = errBody.message;
      } catch {
        /* body wasn't JSON */
      }
      throw new Error(errorMessage);
    }

    const data: ISignDexDocumentsResponse = await response.json();
    console.log(
      LOG_SOURCE,
      `Documents loaded: ${data.data?.length || 0} / ${data.total || 0}`,
    );
    return data;
  }

  // ═══════════════════════════════════════════════
  // DOCUMENT DETAIL (used for participants)
  // ═══════════════════════════════════════════════

  /**
   * GET /app/v1/documents/{id}
   * Full document detail, including recipients[].
   */
  public static async getDocumentDetail(
    id: string,
  ): Promise<ISignDexDocumentDetail> {
    if (!id) throw new Error('Document ID is required.');

    const auth = this.getAuthorizationHeader();
    if (!auth) throw new Error('Not authenticated. Please sign in first.');

    const orgId = this.getOrganisationId();
    if (!orgId) {
      throw new Error(
        'Organisation not found. Please sign out and sign in again.',
      );
    }

    const url = `${API_BASE_URL}/app/v1/documents/${encodeURIComponent(id)}`;
    console.log(LOG_SOURCE, `GET ${url}`);

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'GET',
        credentials: 'omit',
        headers: {
          Authorization: auth,
          'X-Org-Id': orgId,
          Accept: 'application/json',
        },
      });
    } catch (networkError) {
      console.error(LOG_SOURCE, networkError as Error);
      throw new Error(
        'Cannot reach SignDex. Please check your internet connection and try again.',
      );
    }

    if (response.status === 401) {
      throw new SignDexAuthError('Session expired. Please sign in again.');
    }
    if (!response.ok) {
      let errorMessage = `Failed to load document detail (error ${response.status}).`;
      try {
        const errBody = await response.json();
        if (errBody?.message) errorMessage = errBody.message;
      } catch {
        /* body wasn't JSON */
      }
      throw new Error(errorMessage);
    }

    const data: ISignDexDocumentDetail = await response.json();
    console.log(
      LOG_SOURCE,
      `Document ${id} loaded: ${data.recipients?.length || 0} recipients`,
    );
    return data;
  }

  // ─────────────────────────────────────────────
  // SIGN OUT
  // ─────────────────────────────────────────────

  public static async signOut(): Promise<void> {
    localStorage.removeItem('signdex_user');
    localStorage.removeItem('signdex_credentials');
    localStorage.removeItem('signdex_organisation_id');
    localStorage.removeItem('signdex_login_time');
    console.log(LOG_SOURCE, 'signOut: cleared client state');
  }

  // ─────────────────────────────────────────────
  // SESSION
  // ─────────────────────────────────────────────

  public static async getSession(): Promise<ISignDexUser | null> {
    try {
      const stored = localStorage.getItem('signdex_credentials');
      if (!stored) return null;

      const creds = JSON.parse(stored) as { email: string; password: string };
      if (!creds.email || !creds.password) return null;

      return await this.login(creds.email, creds.password);
    } catch (err) {
      console.warn(LOG_SOURCE, `Session check failed: ${String(err)}`);
      return null;
    }
  }

  // ─────────────────────────────────────────────
  // HELPERS
  // ─────────────────────────────────────────────

  public static getAuthorizationHeader(): string | null {
    try {
      const stored = localStorage.getItem('signdex_credentials');
      if (!stored) return null;

      const creds = JSON.parse(stored) as { email: string; password: string };
      if (!creds.email || !creds.password) return null;

      return 'Basic ' + this._toBase64(`${creds.email}:${creds.password}`);
    } catch {
      return null;
    }
  }

  public static getOrganisationId(): string | null {
    return localStorage.getItem('signdex_organisation_id');
  }

  public static setOrganisationId(orgId: string): void {
    localStorage.setItem('signdex_organisation_id', orgId);
  }

  public static async authenticatedGet<T>(path: string): Promise<T> {
    const auth = this.getAuthorizationHeader();
    if (!auth) throw new Error('Not authenticated. Please sign in first.');

    const response = await fetch(`${API_BASE_URL}${path}`, {
      method: 'GET',
      credentials: 'omit',
      headers: {
        'Authorization': auth,
        'Accept': 'application/json'
      }
    });

    if (response.status === 401) throw new Error('Session expired. Please sign in again.');
    if (!response.ok) throw new Error(`Request failed: ${response.status}`);
    return response.json() as Promise<T>;
  }

  public static async authenticatedPost<T>(
    path: string,
    body: unknown
  ): Promise<T> {
    const auth = this.getAuthorizationHeader();
    if (!auth) throw new Error('Not authenticated. Please sign in first.');

    const response = await fetch(`${API_BASE_URL}${path}`, {
      method: 'POST',
      credentials: 'omit',
      headers: {
        'Authorization': auth,
        'Accept': 'application/json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    });

    if (response.status === 401) throw new Error('Session expired. Please sign in again.');
    if (!response.ok) throw new Error(`Request failed: ${response.status}`);
    return response.json() as Promise<T>;
  }

  private static _toBase64(input: string): string {
    try {
      const utf8 = unescape(encodeURIComponent(input));
      return btoa(utf8);
    } catch {
      return btoa(input);
    }
  }

  public static async getOrgMembers(): Promise<Array<{ id: string; name: string; email: string }>> {
  const auth = this.getAuthorizationHeader();
  const orgId = this.getOrganisationId();
  if (!auth || !orgId) return [];

  const res = await fetch(`${API_BASE_URL}/app/v1/documents/recipient-lookup?limit=100`, {
    method: 'GET',
    credentials: 'omit',
    headers: { Authorization: auth, 'X-Org-Id': orgId, Accept: 'application/json' }
  });

  if (!res.ok) return [];
  const json = await res.json();
  return json.data || [];
}
  /**
   * POST /app/v1/documents/draft
   * Creates a draft envelope.
   */
  public static async saveDraft(
    request: ISignDexEnvelopeRequest
  ): Promise<unknown> {
    const auth = this.getAuthorizationHeader();
    if (!auth) throw new Error('Not authenticated. Please sign in first.');

    const orgId = this.getOrganisationId();
    if (!orgId) {
      throw new Error('Organisation not found. Please sign out and sign in again.');
    }

    if (!request.files || request.files.length === 0) {
      throw new Error('No files to save.');
    }

    // ─── Step 1: Download files ───
    const fileBlobs: Blob[] = [];
    for (const file of request.files) {
      // 👇 CHECK: If it's a Word document (no fileRef), use the Base64 PDF from localStorage
      if (!file.fileRef) {
        console.log(LOG_SOURCE, `Using Base64 PDF for Word document: ${file.fileName}`);
        const base64Data = localStorage.getItem("pdfBlobBase64");
        if (!base64Data) {
          throw new Error("No PDF data found for the Word document.");
        }
        const b64 = base64Data.split(",")[1] || "";
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        fileBlobs.push(new Blob([bytes], { type: "application/pdf" }));
        continue;
      }

      const siteUrl = file.siteUrl.replace(/\/+$/, "");
      const siteRelative = file.siteUrl.replace(/^https?:\/\/[^/]+/, "");
      let relativePath = file.fileRef;

      if (siteRelative && relativePath.startsWith(siteRelative)) {
        relativePath = relativePath.substring(siteRelative.length);
      } else {
        relativePath = relativePath.replace(/^\/sites\/[^/]+/, "");
      }

      const suffix = relativePath.startsWith("/") ? relativePath : `/${relativePath}`;
      const downloadUrl = `${siteUrl}${suffix}`;

      const fileResp = await fetch(downloadUrl, {
        method: "GET",
        credentials: "same-origin",
        headers: { Accept: "application/pdf,*/*" },
      });

      if (!fileResp.ok) {
        throw new Error(`Failed to download "${file.fileName}" from SharePoint.`);
      }
      fileBlobs.push(await fileResp.blob());
    }

    // ─── Step 2: Build the "draft" JSON object ───
    const draftData = {
      title: request.title,
      subject: request.subject,
      message: request.message,
      expiresAt: request.expiresAt,
      caCode: request.caCode,
      recipients: request.recipients.map(r => ({
        key: r.ref, // Draft API uses `key` instead of `ref`
        email: r.email,
        name: r.name,
        role: r.role,
        signingOrder: r.signingOrder,
        group: r.group,
        authType: r.authType
      })),
      fields: request.fields.map(f => ({
        recipientKey: f.recipientRef, // Draft API uses `recipientKey`
        type: f.type,
        page: f.page,
        positionX: f.positionX,
        positionY: f.positionY,
        width: f.width,
        height: f.height,
        documentFileIndex: f.documentFileIndex
      })),
      workflow: request.workflow,
    };

    // ─── Step 3: Build FormData ───
    const formData = new FormData();

    // Append all files under 'files'
    for (let i = 0; i < request.files.length; i++) {
      formData.append('files', fileBlobs[i], request.files[i].fileName);
    }

    // Append the draft JSON as a string
    formData.append('draft', JSON.stringify(draftData));

    // ─── Step 4: POST to SignDex ───
    const url = `${API_BASE_URL}/app/v1/documents/draft`;
    console.log(LOG_SOURCE, `POST ${url} (draft)`);

    const response = await fetch(url, {
      method: 'POST',
      credentials: 'omit',
      headers: {
        'Authorization': auth,
        'X-Org-Id': orgId,
        'Accept': 'application/json'
      },
      body: formData
    });

    if (response.status === 401) {
      throw new SignDexAuthError('Session expired. Please sign in again.');
    }

    if (!response.ok) {
      let errorMessage = `Failed to save draft (error ${response.status}).`;
      try {
        const errBody = await response.json();
        if (errBody?.message) errorMessage = errBody.message;
      } catch { /* ignore */ }
      throw new Error(errorMessage);
    }

    return await response.json();
  }

    public static async getDocumentDownloadUrl(id: string): Promise<string | null> {
    const auth = this.getAuthorizationHeader();
    const orgId = this.getOrganisationId();
    if (!auth || !orgId) return null;

    const res = await fetch(`${API_BASE_URL}/app/v1/documents/${id}`, {
      method: 'GET',
      credentials: 'omit',
      headers: { Authorization: auth, 'X-Org-Id': orgId, Accept: 'application/json' }
    });

    if (!res.ok) return null;
    const data = await res.json();

    // The API response usually has a signedDownloadUrl or downloadUrl field
    return data.signedDownloadUrl || data.downloadUrl || null;
  }

  // ─────────────────────────────────────────────
  // ORGANISATION GROUPS (NEW)
  // ─────────────────────────────────────────────

  /**
   * Step 1: organisation id (saved at login, or GET /app/v1/organisations)
   * Step 2: GET /app/v1/organisations/{orgId}/groups
   */
  public static async getOrganisationGroups(): Promise<ISignDexGroup[]> {
    const auth = this.getAuthorizationHeader();
    if (!auth) throw new Error('Not authenticated. Please sign in first.');

    let orgId = this.getOrganisationId();
    if (!orgId) {
      const org = await this.getOrganisation();
      orgId = org.id;
      this.setOrganisationId(orgId);
    }

    const url = `${API_BASE_URL}/app/v1/organisations/${encodeURIComponent(orgId)}/groups`;
    console.log(LOG_SOURCE, `GET ${url}`);

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'GET',
        credentials: 'omit',
        headers: { Authorization: auth, 'X-Org-Id': orgId, Accept: 'application/json' },
      });
    } catch (networkError) {
      console.error(LOG_SOURCE, networkError as Error);
      throw new Error('Cannot reach SignDex. Please check your internet connection and try again.');
    }

    if (response.status === 401) {
      throw new SignDexAuthError('Session expired. Please sign in again.');
    }
    if (!response.ok) {
      let msg = `Failed to load groups (error ${response.status}).`;
      try {
        const errBody = await response.json();
        if (errBody?.message) msg = errBody.message;
      } catch { /* body wasn't JSON */ }
      throw new Error(msg);
    }

    const json = await response.json();

    const list: Array<Record<string, any>> = Array.isArray(json)
      ? json
      : (json?.data || json?.groups || []);

    return list.map((g) => {
      const rawMembers: Array<Record<string, any>> = Array.isArray(g.members)
        ? g.members
        : Array.isArray(g.users) ? g.users : [];

      const members: ISignDexGroupMember[] = rawMembers.map((m) => {
        const u = m.user || m;
        return {
          id: String(u.id || m.userId || ''),
          name: String(u.name || u.fullName || ''),
          email: String(u.email || ''),
        };
      });

      const count =
        Number(g.memberCount ?? g.membersCount ?? g._count?.members ?? members.length) || 0;

      return {
        id: String(g.id),
        name: String(g.name || g.title || 'Unnamed group'),
        memberCount: count,
        members,
      };
    });
  }
}
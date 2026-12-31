import * as React from "react";
import { createRoot } from "react-dom/client";
import { toast } from "react-toastify";
import {
  DefaultButton,
  PrimaryButton,
  Dropdown,
  Icon,
  Spinner,
  SpinnerSize,
} from "@fluentui/react";

import { BaseDialog, IDialogConfiguration } from "./dialogs/BaseDialog";
import signdexLogo from "../assets/signdex-logo.png";
import PdfPreview from "./DocumentPreview";
import { showSignDexToast } from "./SignDexToast";
import { SignDexApiService, SignDexAuthError } from "./SignDexApiService";
import { WordToPdfConverter } from "./WordToPdfConverter";

import SignDexRecipientStep from "./components/SignDexRecipient";
import SignDexPlaceFieldsStep from "./components/SignDexPlaceFields";
import SignDexReviewAndSendStep from "./components/SignDexReviewAndSend";
import {
  fieldLabel,
  recipientError,
  buildEnvelopeParts,
} from "./components/SignDexWizardShared";
import type {
  IPageThumbnail,
  IPlacedField,
  ISignDexCredit,
  ISignDexGroup,
  ISignDexRecipient,
  ISignDexSelectedFile,
  SignOrderMode,
  SigningMode,
} from "./components/SignDexWizardTypes";
import { MAX_RECIPIENTS } from "./components/SignDexWizardTypes";

// Works whether the scss loader returns the class map directly or as `.default`
const _rs = require("./SignDexRecipientWizardDialog.module.scss");
const styles: any = _rs && _rs.default ? _rs.default : _rs;
const _ps = require("./SignDexPlaceFieldsWizardDialog.module.scss");
const pfStyles: any = _ps && _ps.default ? _ps.default : _ps;

// ═══════════════════════════════════════════════
// PROPS / STATE
// ═══════════════════════════════════════════════

interface ISignDexWizardDialogProps {
  close: () => void;
  selectedFile: ISignDexSelectedFile;
  selectedFiles?: ISignDexSelectedFile[];
}

interface ISignDexWizardDialogState {
  currentStep: number;
  signOrder: SignOrderMode;
  recipients: ISignDexRecipient[];
  errorMessage: string;
  isSubmitting: boolean;
  previewErrored: boolean;
  activeRecipientIndex: number;
  placedFields: IPlacedField[];
  pdfZoom: number;
  pdfCurrentPage: number;
  pdfTotalPages: number;
  pageThumbnails: IPageThumbnail[];
  signingDeadline: string;
  selectedFileIndex: number;
  armedFieldType: IPlacedField["type"] | null;
  envelopName: string;
  envelopExpiryDays: number;
  emailSubject: string;
  messageText: string;
  loading: boolean;
  groups: ISignDexGroup[];
  groupsLoading: boolean;
  signingMode: SigningMode;
  availableCredits: ISignDexCredit[];
  signatureType: string; // "INTERNAL" or a provider code such as "NAMIRIAL"
}

// Three real steps. The bar on top shows "Document" as already done
// (in Word the document is the one that is open), like the SharePoint wizard.
const TOTAL_STEPS = 3;
const STEP_LABELS = [
  "Document",
  "Add Signers",
  "Prepare Document",
  "Review & send",
];

// ═══════════════════════════════════════════════
// 1. CONTENT COMPONENT (the UI)
// ═══════════════════════════════════════════════

class SignDexWizardDialogContent extends React.Component<
  ISignDexWizardDialogProps,
  ISignDexWizardDialogState
> {
  private _escapeHandler: ((e: KeyboardEvent) => void) | null = null;
  private _pdfObjectUrl: string | null = null;
  private _pdfRaw: string | null = null;
  private _pdfName = "document.pdf";

  constructor(props: ISignDexWizardDialogProps) {
    super(props);
    this.state = {
      currentStep: 0,
      signOrder: "in_order",
      recipients: [
        { id: this._newId(), fullName: "", email: "", role: "NeedsToSign" },
      ],
      errorMessage: "",
      isSubmitting: false,
      previewErrored: false,
      activeRecipientIndex: 0,
      placedFields: [],
      pdfZoom: 1,
      pdfCurrentPage: 1,
      pdfTotalPages: 1,
      pageThumbnails: [],
      signingDeadline: this._defaultDeadline(),
      selectedFileIndex: 0,
      armedFieldType: null,
      envelopName: "",
      envelopExpiryDays: 120,
      emailSubject: "",
      messageText: "",
      loading: false,
      groups: [],
      groupsLoading: false,
      signingMode: "standard",
      availableCredits: [],
      signatureType: "INTERNAL",
    };
  }

  public async componentDidMount(): Promise<void> {
    this._escapeHandler = (e: KeyboardEvent) => {
      if (e.key === "Escape") this.setState({ armedFieldType: null });
    };
    document.addEventListener("keydown", this._escapeHandler);

    // Provider cards (fire and forget, the form does not wait for it)
    this._loadCredits().catch((err) =>
      console.warn("[SignDex] Failed to load credits", err),
    );

    // Convert the Base64 Word doc to a PDF Blob URL
    const base64Data = localStorage.getItem("fileBlobBase64");
    if (base64Data && this.props.selectedFile) {
      try {
        this.setState({ loading: true });
        const pdfUrl = await WordToPdfConverter.convert(base64Data);
        this.props.selectedFile.previewUrl = pdfUrl;
        this.setState({ loading: false });
      } catch (err) {
        console.error("Failed to convert docx to pdf", err);
        this.setState({ loading: false });
      }
    }
  }

  public componentWillUnmount(): void {
    if (this._escapeHandler) {
      document.removeEventListener("keydown", this._escapeHandler);
      this._escapeHandler = null;
    }
    if (this._pdfObjectUrl) {
      URL.revokeObjectURL(this._pdfObjectUrl);
      this._pdfObjectUrl = null;
    }
  }

  // ═══════════════════════════════════════════════
  // HELPERS
  // ═══════════════════════════════════════════════

  /** getOrganisationGroups / getBillingCredits exist once SignDexApiService is copied from the SharePoint project. */
  private get _api(): any {
    return SignDexApiService as any;
  }

  /**
   * Turns the stored PDF into a blob URL. The URL is reused while the stored data
   * is unchanged (typing in the form no longer reloads the preview) and rebuilt
   * whenever the stored PDF or its name changes, so the left panel always shows
   * the current document.
   */
  private _getPdfPreviewInfo(): { url: string; name: string } | null {
    const raw = localStorage.getItem("pdfBlobBase64");
    if (!raw) return null;
    const name = localStorage.getItem("pdfFileName") || "document.pdf";

    if (!this._pdfObjectUrl || raw !== this._pdfRaw || name !== this._pdfName) {
      const stored = getStoredPdf();
      if (!stored) return null;
      if (this._pdfObjectUrl) URL.revokeObjectURL(this._pdfObjectUrl);
      this._pdfObjectUrl = URL.createObjectURL(stored.blob);
      this._pdfRaw = raw;
      this._pdfName = stored.name;
    }
    return { url: this._pdfObjectUrl as string, name: this._pdfName };
  }

  private get _allFiles(): ISignDexSelectedFile[] {
    return this.props.selectedFiles && this.props.selectedFiles.length > 0
      ? this.props.selectedFiles
      : [this.props.selectedFile];
  }

  private get _activeFile(): ISignDexSelectedFile {
    const list = this._allFiles;
    const idx = Math.min(this.state.selectedFileIndex, list.length - 1);
    return list[idx] || this.props.selectedFile;
  }

  private get _hasMultipleFiles(): boolean {
    return this._allFiles.length > 1;
  }

  private _isLoggedIn = (): boolean => {
    return SignDexApiService.getAuthorizationHeader() !== null;
  };

  private _handleLogoutClick = async (): Promise<void> => {
    try {
      await SignDexApiService.signOut();
      toast.success("Signed out of SignDex.");

      // Tell BaseDialog (parent window) to close this dialog
      Office.context.ui.messageParent(JSON.stringify({ action: "close" }));
    } catch (err) {
      console.warn("[SignDex] Logout error:", err);
      toast.error("Failed to log out.");
    }
  };

  private _loadCredits = async (): Promise<void> => {
    const api = this._api;
    if (!this._isLoggedIn() || typeof api.getBillingCredits !== "function") {
      return;
    }
    const credits: ISignDexCredit[] = await api.getBillingCredits();
    // CA providers only
    this.setState({
      availableCredits: credits.filter((c) => c.creditType === "CA"),
    });
  };

  private _renderFieldsPlacedList = (): JSX.Element => {
    const { placedFields, recipients } = this.state;
    const { _allFiles } = this;

    if (placedFields.length === 0) {
      return (
        <div className={styles.fieldsPlacedEmpty}>
          No fields have been placed yet.
        </div>
      );
    }

    return (
      <div className={styles.fieldsPlacedList}>
        {recipients.map((r, idx) => {
          const fieldsForRecipient = placedFields.filter(
            (f) => f.recipientId === r.id,
          );
          if (fieldsForRecipient.length === 0) return null;

          return (
            <div key={r.id} className={styles.fieldsPlacedGroup}>
              <div className={styles.fieldsPlacedRecipient}>
                {idx + 1}. {r.fullName || r.email || "(unnamed)"}
              </div>
              <ul className={styles.fieldsPlacedItems}>
                {fieldsForRecipient.map((f) => {
                  const file = _allFiles[f.fileIndex] || { name: "Unknown" };
                  return (
                    <li key={f.id} className={styles.fieldsPlacedItem}>
                      {fieldLabel(f.type)} — page {f.page}
                      {_allFiles.length > 1 && (
                        <>
                          {" "}
                          <span className={styles.fieldsPlacedFile}>
                            ({file.name})
                          </span>
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    );
  };

  // ═══════════════════════════════════════════════
  // RENDER
  // ═══════════════════════════════════════════════
  public render(): JSX.Element {
    const pdfInfo = this._getPdfPreviewInfo();
    const pageCount = Number(this._activeFile.pageCount);

    return (
      <div className={styles.wizardContainer}>
        {/* Loading overlay */}
        {this.state.isSubmitting && (
          <div className={styles.loadingOverlay}>
            <Spinner size={SpinnerSize.large} />
            <div className={styles.loadingText}>Please wait...</div>
          </div>
        )}

        {/* HEADER (the Office dialog already has its own X) */}
        <div className={styles.header}>
          <div className={styles.headerLeft}>
            <img
              src={signdexLogo}
              alt="SignDex"
              className={styles.headerLogo}
            />
            <div className={styles.headerBreadcrumb}>
              Word / Document / Send for signature
            </div>
          </div>
          <div className={styles.headerRight}>
            {this._isLoggedIn() && (
              <button
                className={styles.logoutButton}
                onClick={this._handleLogoutClick}
                type="button"
                title="Logout"
              >
                <Icon iconName="SignOut" />
                <span>Logout</span>
              </button>
            )}
          </div>
        </div>

        {/* STEP PROGRESS BAR */}
        <div className={styles.stepProgressBar}>
          {STEP_LABELS.map((label, idx) => {
            // currentStep 0,1,2 maps to bar positions 1,2,3 ("Document" is position 0)
            const visualStepIndex = this.state.currentStep + 1;
            const isActive = idx === visualStepIndex;
            const isCompleted = idx < visualStepIndex;

            return (
              <React.Fragment key={label}>
                <div className={styles.stepIndicatorItem}>
                  <div
                    className={`${styles.stepIndicatorCircle} ${
                      isActive ? styles.active : isCompleted ? styles.completed : ""
                    }`}
                  >
                    {isCompleted ? <Icon iconName="CheckMark" /> : idx + 1}
                  </div>
                  <span
                    className={`${styles.stepIndicatorLabel} ${
                      isActive ? styles.active : ""
                    }`}
                  >
                    {label}
                  </span>
                </div>
                {idx < STEP_LABELS.length - 1 && (
                  <div className={styles.stepConnector} />
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* BODY */}
        <div className={styles.body}>
          {this.state.currentStep !== 1 && (
            <aside className={styles.leftPanel}>
              <div className={styles.sectionLabel}>SELECTED DOCUMENT</div>

              {this._hasMultipleFiles && (
                <Dropdown
                  selectedKey={String(this.state.selectedFileIndex)}
                  onChange={(_, opt) => {
                    if (!opt) return;
                    this._onSwitchFile(Number(opt.key));
                  }}
                  options={this._allFiles.map((f, i) => ({
                    key: String(i),
                    text: f.name,
                    data: { fullName: f.name },
                  }))}
                  styles={{
                    root: { width: "100%", maxWidth: "100%", marginBottom: 8 },
                    dropdown: { width: "100%", maxWidth: "100%" },
                  }}
                />
              )}

              <div className={styles.fileHeader}>
                <div className={styles.fileIcon}>
                  <Icon iconName="PDF" />
                </div>
                <div className={styles.fileMeta}>
                  <div
                    className={styles.fileName}
                    title={this._activeFile.name}
                  >
                    {this._activeFile.name}
                  </div>
                  <div className={styles.fileInfo}>
                    {this._activeFile.size}
                    {pageCount > 0 && <> · {pageCount} pages</>}
                  </div>
                </div>
              </div>

              <div className={styles.pdfPreview} style={{ overflow: "hidden" }}>
                {pdfInfo ? (
                  <PdfPreview
                    key={`left-panel-${this.state.selectedFileIndex}`}
                    fileRef={pdfInfo.url}
                    siteUrl=""
                    fileName={pdfInfo.name}
                    mode="continuous"
                    autoHeight
                  />
                ) : (
                  <div style={{ padding: 20 }}>No preview</div>
                )}
              </div>

              <div className={styles.pageIndicator}>
                Click to preview in Word
              </div>

              <dl className={styles.metaTable}>
                <div className={styles.metaRow}>
                  <dt>Library</dt>
                  <dd>{this._activeFile.library}</dd>
                </div>
                <div className={styles.metaRow}>
                  <dt>Current version</dt>
                  <dd>{this._activeFile.currentVersion}</dd>
                </div>
                <div className={styles.metaRow}>
                  <dt>Sender</dt>
                  <dd>{this._activeFile.sender}</dd>
                </div>
              </dl>

              {this.state.currentStep === 2 && (
                <div className={styles.leftPanelSection}>
                  <div className={styles.sectionLabel}>FIELDS PLACED</div>
                  {this._renderFieldsPlacedList()}
                </div>
              )}
            </aside>
          )}

          <main
            className={
              this.state.currentStep === 1
                ? styles.rightPanelFull
                : styles.rightPanel
            }
          >
            {this.state.currentStep === 0 && (
              <SignDexRecipientStep
                signOrder={this.state.signOrder}
                recipients={this.state.recipients}
                onToggleSignOrder={this._handleToggleSignOrder}
                onAddRecipient={this._addRecipient}
                onUpdateRecipient={this._updateRecipient}
                onMoveRecipient={this._moveRecipient}
                onRemoveRecipient={this._removeRecipient}
                onAddGroup={this._addGroup}
                groups={this.state.groups}
                groupsLoading={this.state.groupsLoading}
                signingMode={this.state.signingMode}
                onSigningModeChange={(mode) =>
                  this.setState({ signingMode: mode })
                }
                availableCredits={this.state.availableCredits}
                selectedSignatureType={this.state.signatureType}
                onSignatureTypeChange={(type) =>
                  this.setState({ signatureType: type })
                }
              />
            )}

            {this.state.currentStep === 1 && (
              <SignDexPlaceFieldsStep
                allFiles={this._allFiles}
                activeFile={this._activeFile}
                hasMultipleFiles={this._hasMultipleFiles}
                selectedFileIndex={this.state.selectedFileIndex}
                recipients={this.state.recipients}
                activeRecipientIndex={this.state.activeRecipientIndex}
                placedFields={this.state.placedFields}
                armedFieldType={this.state.armedFieldType}
                isFieldDisabled={this._isFieldDisabled}
                disabledReason={this._disabledReason}
                pdfZoom={this.state.pdfZoom}
                pdfCurrentPage={this.state.pdfCurrentPage}
                pdfTotalPages={this.state.pdfTotalPages}
                pageThumbnails={this.state.pageThumbnails}
                signingDeadline={this.state.signingDeadline}
                onSwitchFile={this._onSwitchFile}
                onSelectRecipient={this._handleSelectRecipient}
                onSetZoom={this._setZoom}
                onSelectPage={this._handleSelectPage}
                onLoaded={this._handlePdfLoaded}
                onThumbnailsReady={this._handleThumbnailsReady}
                onFieldDragStart={this._onFieldDragStart}
                onPageVisibilityChange={this._handleSelectPage}
                onPageClick={this._onPageClick}
                onPageDrop={this._onPageDrop}
                onDragOver={this._onDragOver}
                onArmField={this._handleArmField}
                onUpdateField={this._updateField}
                onDeleteField={this._deleteField}
                onDeadlineChange={this._handleDeadlineChange}
                signingMode={this.state.signingMode}
              />
            )}

            {this.state.currentStep === 2 && (
              <SignDexReviewAndSendStep
                recipients={this.state.recipients}
                files={this._allFiles}
                placedFields={this.state.placedFields}
                envelopName={this.state.envelopName}
                envelopExpiryDays={this.state.envelopExpiryDays}
                emailSubject={this.state.emailSubject}
                messageText={this.state.messageText}
                onEnvelopNameChange={this._handleEnvelopNameChange}
                onEnvelopExpiryChange={this._handleEnvelopExpiryChange}
                onEmailSubjectChange={this._handleEmailSubjectChange}
                onMessageChange={this._handleMessageChange}
              />
            )}
          </main>
        </div>

        {/* FOOTER */}
        <div className={styles.footer}>
          <div className={styles.navButtons}>
            {this.state.currentStep > 0 && (
              <DefaultButton
                text="Back"
                onClick={this._handleBack}
                disabled={this.state.isSubmitting}
                styles={{
                  root: {
                    minWidth: 80,
                    height: 30,
                    borderRadius: 4,
                    borderColor: "#000000",
                    color: "#000000",
                  },
                }}
              />
            )}

            {this.state.currentStep < TOTAL_STEPS - 1 && (
              <PrimaryButton
                text="Next"
                onClick={this._handleNext}
                disabled={this.state.isSubmitting}
                styles={{
                  root: {
                    minWidth: 80,
                    height: 30,
                    backgroundColor: "#2563eb",
                    borderColor: "#2563eb",
                    borderRadius: 4,
                  },
                }}
              />
            )}

            {this.state.currentStep === TOTAL_STEPS - 1 && (
              <>
                <DefaultButton
                  text="Save as draft"
                  onClick={this._handleSaveAsDraft}
                  disabled={this.state.isSubmitting}
                  styles={{
                    root: {
                      minWidth: 80,
                      height: 30,
                      borderRadius: 4,
                      borderColor: "#d1d5db",
                      color: "#2563eb",
                      fontWeight: 600,
                    },
                  }}
                />
                <PrimaryButton
                  text="Send for signature"
                  onClick={this._handleSubmit}
                  disabled={this.state.isSubmitting}
                  styles={{
                    root: {
                      minWidth: 100,
                      height: 30,
                      backgroundColor: "#2563eb",
                      borderColor: "#2563eb",
                      borderRadius: 4,
                    },
                  }}
                />
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ═══════════════════════════════════════════════
  // FILE SWITCH
  // ═══════════════════════════════════════════════
  private _onSwitchFile = (index: number): void => {
    this.setState({
      selectedFileIndex: index,
      previewErrored: false,
      pdfCurrentPage: 1,
      pdfTotalPages: 1,
      pageThumbnails: [],
    });
  };

  // ═══════════════════════════════════════════════
  // RECIPIENT HANDLERS
  // ═══════════════════════════════════════════════
  private _newId = (): string =>
    `r-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  private _computeSignOrder = (count: number): SignOrderMode =>
    count >= 2 ? "in_order" : "at_same_time";

  private _handleToggleSignOrder = (checked: boolean): void => {
    this.setState((prev) => ({
      signOrder: checked ? "in_order" : "at_same_time",
      recipients: checked
        ? prev.recipients
        : prev.recipients.map((r) =>
            r.role === "NeedsToApprove" ? { ...r, role: "NeedsToSign" } : r,
          ),
    }));
  };

  private _addRecipient = (): void => {
    if (this.state.recipients.length >= MAX_RECIPIENTS) {
      toast.warning(
        `You can add up to ${MAX_RECIPIENTS} recipients per document.`,
      );
      return;
    }
    this.setState((prev) => {
      const recipients = [
        ...prev.recipients,
        { id: this._newId(), fullName: "", email: "", role: "NeedsToSign" },
      ];
      return {
        recipients,
        signOrder: this._computeSignOrder(recipients.length),
      };
    });
  };

  private _loadGroups = async (): Promise<void> => {
    if (this.state.groups.length > 0 || this.state.groupsLoading) return;
    const api = this._api;
    if (typeof api.getOrganisationGroups !== "function") return;

    this.setState({ groupsLoading: true });
    try {
      const groups: ISignDexGroup[] = await api.getOrganisationGroups();
      this.setState({ groups, groupsLoading: false });
    } catch (err) {
      this.setState({ groupsLoading: false });
      if (err instanceof SignDexAuthError) {
        toast.error("Your session has expired. Please sign in again.");
        this.props.close();
        return;
      }
      toast.error(
        err instanceof Error ? err.message : "Could not load groups.",
      );
    }
  };

  private _addGroup = (): void => {
    if (typeof this._api.getOrganisationGroups !== "function") {
      toast.warning("Groups are not available in this add-in yet.");
      return;
    }
    if (this.state.recipients.length >= MAX_RECIPIENTS) {
      toast.warning(
        `You can add up to ${MAX_RECIPIENTS} recipients per document.`,
      );
      return;
    }

    this._loadGroups().catch((err) =>
      console.error("[SignDex] Unhandled loadGroups error", err),
    );

    this.setState((prev) => {
      const row: ISignDexRecipient = {
        id: this._newId(),
        fullName: "",
        email: "",
        role: "NeedsToSign",
        kind: "group",
        groupId: "",
        groupName: "",
        memberCount: 0,
        quorum: undefined,
      };
      const recipients = [...prev.recipients, row];
      return {
        recipients,
        signOrder: this._computeSignOrder(recipients.length),
      };
    });
  };

  private _removeRecipient = (id: string): void => {
    this.setState((prev) => {
      const recipients = prev.recipients.filter((r) => r.id !== id);
      return {
        recipients,
        placedFields: prev.placedFields.filter((f) => f.recipientId !== id),
        signOrder: this._computeSignOrder(recipients.length),
      };
    });
  };

  private _updateRecipient = (
    id: string,
    patch: Partial<ISignDexRecipient>,
  ): void => {
    this.setState((prev) => ({
      recipients: prev.recipients.map((r) =>
        r.id === id ? { ...r, ...patch } : r,
      ),
      placedFields:
        patch.role === "ReceivesACopy"
          ? prev.placedFields.filter((f) => f.recipientId !== id)
          : prev.placedFields,
    }));
  };

  // Drag-and-drop reorder
  private _moveRecipient = (dragIndex: number, hoverIndex: number): void => {
    this.setState((prev) => {
      const next = [...prev.recipients];
      const dragged = next[dragIndex];
      if (!dragged) return null;
      next.splice(dragIndex, 1);
      next.splice(hoverIndex, 0, dragged);
      return { recipients: next };
    });
  };

  // ═══════════════════════════════════════════════
  // PLACE FIELDS HANDLERS
  // ═══════════════════════════════════════════════
  private _handleSelectRecipient = (idx: number): void => {
    this.setState({ activeRecipientIndex: idx });
  };

  private _setZoom = (zoom: number): void => {
    const clamped = Math.max(0.5, Math.min(3, zoom));
    this.setState({ pdfZoom: clamped });
  };

  private _handleSelectPage = (pageNumber: number): void => {
    this.setState({ pdfCurrentPage: pageNumber });
  };

  private _handlePdfLoaded = (total: number): void => {
    this.setState((prev) => ({
      pdfTotalPages: total,
      pdfCurrentPage: Math.min(prev.pdfCurrentPage, total),
    }));
  };

  private _handleThumbnailsReady = (thumbs: IPageThumbnail[]): void => {
    this.setState({ pageThumbnails: thumbs });
  };

  private _handleDeadlineChange = (value: string): void => {
    this.setState({ signingDeadline: value });
  };

  private _handleArmField = (type: IPlacedField["type"]): void => {
    this.setState((prev) => ({
      armedFieldType: prev.armedFieldType === type ? null : type,
    }));
  };

  private _handleEnvelopNameChange = (value: string): void => {
    this.setState({ envelopName: value });
  };

  private _handleEnvelopExpiryChange = (value: number): void => {
    const clamped = Math.max(1, Math.min(365, value));
    const d = new Date();
    d.setDate(d.getDate() + clamped);
    this.setState({
      envelopExpiryDays: clamped,
      signingDeadline: d.toISOString().slice(0, 10),
    });
  };

  private _handleEmailSubjectChange = (value: string): void => {
    this.setState({ emailSubject: value });
  };

  private _handleMessageChange = (value: string): void => {
    this.setState({ messageText: value });
  };

  private _onFieldDragStart = (
    e: React.DragEvent<HTMLButtonElement>,
    fieldType: IPlacedField["type"],
  ): void => {
    e.dataTransfer.setData("application/x-signdex-field-type", fieldType);
    e.dataTransfer.effectAllowed = "copy";
  };

  private _onPageClick = (
    e: React.MouseEvent<HTMLDivElement>,
    pageNumber: number,
  ): void => {
    const fieldType = this.state.armedFieldType;
    if (!fieldType) return;

    const target = e.target as HTMLElement;
    if (target.closest(`.${pfStyles.fieldMarker}`)) return;

    const activeRecipient =
      this.state.recipients[this.state.activeRecipientIndex];
    if (!activeRecipient) return;
    if (activeRecipient.role === "ReceivesACopy") return;
    if (this._isFieldDisabled(fieldType, activeRecipient.id)) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;

    const isCfr = fieldType === "cfr11";
    const defaultWidth = isCfr ? 40 : 20;
    const defaultHeight = isCfr ? 10 : 5;

    const newField: IPlacedField = {
      id: `f-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: fieldType,
      recipientId: activeRecipient.id,
      x: Math.max(0, Math.min(100 - defaultWidth, x - defaultWidth / 2)),
      y: Math.max(0, Math.min(100 - defaultHeight, y - defaultHeight / 2)),
      width: defaultWidth,
      height: defaultHeight,
      page: pageNumber,
      fileIndex: this.state.selectedFileIndex,
    };

    this.setState((prev) => ({
      placedFields: [...prev.placedFields, newField],
    }));
  };

  private _onPageDrop = (
    e: React.DragEvent<HTMLDivElement>,
    pageNumber: number,
  ): void => {
    e.preventDefault();
    const fieldType = e.dataTransfer.getData(
      "application/x-signdex-field-type",
    );
    if (!fieldType) return;

    const activeRecipient =
      this.state.recipients[this.state.activeRecipientIndex];
    if (!activeRecipient) return;
    if (activeRecipient.role === "ReceivesACopy") return;
    if (
      this._isFieldDisabled(
        fieldType as IPlacedField["type"],
        activeRecipient.id,
      )
    ) {
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;

    const isCfr = fieldType === "cfr11";
    const defaultWidth = isCfr ? 40 : 20;
    const defaultHeight = isCfr ? 10 : 5;

    const newField: IPlacedField = {
      id: `f-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: fieldType as IPlacedField["type"],
      recipientId: activeRecipient.id,
      x: Math.max(0, Math.min(80, x - 10)),
      y: Math.max(0, Math.min(95, y - 2.5)),
      width: defaultWidth,
      height: defaultHeight,
      page: pageNumber,
      fileIndex: this.state.selectedFileIndex,
    };

    this.setState((prev) => ({
      placedFields: [...prev.placedFields, newField],
    }));
  };

  private _onDragOver = (e: React.DragEvent<HTMLDivElement>): void => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  };

  private _updateField = (id: string, patch: Partial<IPlacedField>): void => {
    this.setState((prev) => ({
      placedFields: prev.placedFields.map((f) =>
        f.id === id ? { ...f, ...patch } : f,
      ),
    }));
  };

  private _deleteField = (id: string): void => {
    this.setState((prev) => ({
      placedFields: prev.placedFields.filter((f) => f.id !== id),
    }));
  };

  private _isFieldDisabled = (
    fieldType: IPlacedField["type"],
    recipientId: string,
  ): boolean => {
    if (!recipientId) return false;
    const placedForRecipient = this.state.placedFields.filter(
      (f) =>
        f.recipientId === recipientId &&
        f.fileIndex === this.state.selectedFileIndex,
    );
    const hasSignature = placedForRecipient.some((f) => f.type === "signature");
    const hasCfr11 = placedForRecipient.some((f) => f.type === "cfr11");
    if (hasSignature && fieldType === "cfr11") return true;
    if (hasCfr11 && fieldType !== "text") return true;
    return false;
  };

  private _disabledReason = (
    fieldType: IPlacedField["type"],
    recipientId: string,
  ): string => {
    const placedForRecipient = this.state.placedFields.filter(
      (f) =>
        f.recipientId === recipientId &&
        f.fileIndex === this.state.selectedFileIndex,
    );
    const hasSignature = placedForRecipient.some((f) => f.type === "signature");
    const hasCfr11 = placedForRecipient.some((f) => f.type === "cfr11");
    if (hasCfr11) {
      return "Only Text can be placed alongside a 21 CFR Part 11 field.";
    }
    if (hasSignature && fieldType === "cfr11") {
      return "Cannot place 21 CFR Part 11 alongside a Signature field.";
    }
    return "Field unavailable.";
  };

  // ═══════════════════════════════════════════════
  // NAVIGATION
  // ═══════════════════════════════════════════════
  private _handleBack = (): void => {
    this.setState((prev) => ({
      currentStep: Math.max(0, prev.currentStep - 1),
      errorMessage: "",
    }));
  };

  private _handleNext = (): void => {
    this.setState({ errorMessage: "" }, () => {
      if (!this._validateCurrentStep()) return;
      this.setState((prev) => {
        const goingToReview = prev.currentStep === 1;
        const baseUpdate: Partial<ISignDexWizardDialogState> = {
          currentStep: Math.min(TOTAL_STEPS - 1, prev.currentStep + 1),
        };
        if (goingToReview) {
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          const deadlineDate = new Date(prev.signingDeadline);
          deadlineDate.setHours(0, 0, 0, 0);
          const diffMs = deadlineDate.getTime() - today.getTime();
          baseUpdate.envelopExpiryDays = Math.max(
            1,
            Math.round(diffMs / 86400000),
          );
        }
        return baseUpdate as ISignDexWizardDialogState;
      });
    });
  };

  // ═══════════════════════════════════════════════
  // SAVE AS DRAFT / SEND
  // ═══════════════════════════════════════════════
  private _handleSaveAsDraft = async (): Promise<void> => {
    if (!this._validateCurrentStep()) return;
    if (!this._validateFieldsStep()) {
      this.setState({ currentStep: 1 });
      return;
    }

    this.setState({ isSubmitting: true });

    try {
      const files = this._allFiles;
      const { recipients, fields, workflow } = buildEnvelopeParts(
        this.state.recipients,
        this.state.placedFields,
        this.state.signOrder,
        this.state.groups,
      );

      const response = await SignDexApiService.saveDraft({
        files: files.map((f) => ({
          fileRef: f.fileRef || "",
          siteUrl: f.siteUrl || "",
          fileName: f.name,
        })),
        title: this.state.envelopName.trim(),
        subject: this.state.emailSubject.trim(),
        message: this.state.messageText.trim(),
        expiresAt: new Date(this.state.signingDeadline).toISOString(),
        caCode: this.state.signatureType,
        recipients,
        fields,
        workflow,
      });
      this.setState({ isSubmitting: false });
      console.log("[SignDex] Draft saved:", response);
      toast.success("Draft saved successfully.");
      await this._closeAfterToast();          // 👈 was: this.props.close();
    } catch (err) {
      this.setState({ isSubmitting: false });

      if (err instanceof SignDexAuthError) {
        toast.error("Your session has expired. Please sign in again.");
        await this._closeAfterToast();          // 👈 was: this.props.close();
        return;
      }

      const errorMessage =
        err instanceof Error ? err.message : "Failed to save draft.";
      showSignDexToast(errorMessage, "error");
    }
  };

  private _handleSubmit = async (): Promise<void> => {
    if (!this._validateCurrentStep()) return;
    if (!this._validateFieldsStep()) {
      this.setState({ currentStep: 1 });
      return;
    }

    this.setState({ isSubmitting: true });

    try {
      const files = this._allFiles;
      const { recipients, fields, workflow, summary } = buildEnvelopeParts(
        this.state.recipients,
        this.state.placedFields,
        this.state.signOrder,
        this.state.groups,
      );

      const response = await SignDexApiService.sendEnvelope({
        files: files.map((f) => ({
          fileRef: f.fileRef || "",
          siteUrl: f.siteUrl || "",
          fileName: f.name,
        })),
        title: this.state.envelopName.trim(),
        subject: this.state.emailSubject.trim(),
        message: this.state.messageText.trim(),
        expiresAt: new Date(this.state.signingDeadline).toISOString(),
        caCode: this.state.signatureType,
        recipients,
        fields,
        workflow,
      });

      console.log("[SignDex] Envelope sent:", response);

      const envelopeTitle =
        response?.document?.title || this.state.envelopName;
      const envelopExpiryDate = new Date(this.state.signingDeadline)
        .toISOString()
        .slice(0, 10);

      this.setState({ isSubmitting: false });

      showSignDexToast(
        {
          intro: "Sent for signature successfully.",
          sections: [
            { heading: "Envelope", items: [envelopeTitle], color: "#107c10" },
            { heading: "Recipients", items: summary, color: "#0078d4" },
            { heading: "Expires", items: [envelopExpiryDate], color: "#ff8c00" },
          ],
        },
        "success",
        8000,
      );

      await this._closeAfterToast();          // 👈 was: this.props.close();
    } catch (err) {
      this.setState({ isSubmitting: false });

      if (err instanceof SignDexAuthError) {
        showSignDexToast(
          "Your session has expired. Please sign in again.",
          "error",
        );
        await this._closeAfterToast();          // 👈 was: this.props.close();
        return;
      }

      const errorMessage =
        err instanceof Error ? err.message : "Failed to send for signature.";
      showSignDexToast(errorMessage, "error");
    }
  };

  // The toast lives inside this dialog window, so give it a moment to be read before closing.
private _closeAfterToast = async (delayMs: number = 1500): Promise<void> => {
  await new Promise<void>((resolve) => window.setTimeout(resolve, delayMs));
  try {
    await this.props.close();
    console.log("[SignDex] close() resolved");
  } catch (e) {
    console.error("[SignDex] close() failed:", e);
  }
};

  private _defaultDeadline(): string {
    const d = new Date();
    d.setMonth(d.getMonth() + 1);
    return d.toISOString().slice(0, 10);
  }

  // ═══════════════════════════════════════════════
  // VALIDATION
  // ═══════════════════════════════════════════════
  private _validateFieldsStep = (): boolean => {
    const signers = this.state.recipients.filter(
      (r) => r.role === "NeedsToSign",
    );

    for (const r of signers) {
      const fieldsForSigner = this.state.placedFields.filter(
        (f) => f.recipientId === r.id,
      );
      if (fieldsForSigner.length === 0) {
        const who =
          r.fullName || `Recipient ${this.state.recipients.indexOf(r) + 1}`;
        showSignDexToast(
          `Please place at least one field for ${who}.`,
          "error",
        );
        return false;
      }
      const hasSignature = fieldsForSigner.some(
        (f) => f.type === "signature" || f.type === "cfr11",
      );
      if (!hasSignature) {
        const who =
          r.fullName || `Recipient ${this.state.recipients.indexOf(r) + 1}`;
        showSignDexToast(`Please place a Signature field for ${who}.`, "error");
        return false;
      }
    }
    return true;
  };

  private _validateCurrentStep = (): boolean => {
    if (this.state.currentStep === 2) {
      if (!this.state.envelopName.trim()) {
        toast.error("Please enter an Envelop Name.");
        return false;
      }
      if (!this.state.emailSubject.trim()) {
        toast.error("Please enter an Email Subject.");
        return false;
      }
    }

    if (this.state.currentStep === 0) {
      const recipients = this.state.recipients;

      if (recipients.length > MAX_RECIPIENTS) {
        toast.error(`Maximum ${MAX_RECIPIENTS} recipients allowed.`);
        return false;
      }
      if (recipients.length === 0) {
        toast.error("Add at least one recipient.");
        return false;
      }

      // Name / email / group / quorum checks, one message per problem
      for (let i = 0; i < recipients.length; i++) {
        const msg = recipientError(recipients[i], i);
        if (msg) {
          toast.error(msg);
          return false;
        }
      }

      // Duplicate emails (groups have no email of their own)
      const emailSet = new Set<string>();
      for (let i = 0; i < recipients.length; i++) {
        if (recipients[i].kind === "group") continue;
        const email = recipients[i].email.trim().toLowerCase();
        if (emailSet.has(email)) {
          toast.error(
            `Recipient ${i + 1}: "${recipients[i].email}" is already used by another recipient.`,
          );
          return false;
        }
        emailSet.add(email);
      }

      const signers = recipients.filter((r) => r.role === "NeedsToSign");
      const approvers = recipients.filter((r) => r.role === "NeedsToApprove");
      const receivers = recipients.filter((r) => r.role === "ReceivesACopy");

      if (signers.length === 0) {
        if (approvers.length > 0) {
          toast.error(
            'An approver alone is not enough. Add at least one recipient with the "Needs to Sign" role.',
          );
        } else if (receivers.length > 0) {
          toast.error(
            'You have only copy recipients. Add at least one recipient with the "Needs to Sign" role.',
          );
        } else {
          toast.error(
            'At least one recipient must have the "Needs to Sign" role.',
          );
        }
        return false;
      }

      let lastSignerIndex = -1;
      for (let i = recipients.length - 1; i >= 0; i--) {
        if (recipients[i].role === "NeedsToSign") {
          lastSignerIndex = i;
          break;
        }
      }

      for (let i = 0; i < recipients.length; i++) {
        const r = recipients[i];
        if (r.role === "NeedsToApprove") {
          if (i === recipients.length - 1) {
            toast.error(
              `Recipient ${i + 1} (Approver): An approver cannot be the last recipient. Add a signer after this approver.`,
            );
            return false;
          }
          if (lastSignerIndex <= i) {
            toast.error(
              `Recipient ${i + 1} (Approver): An approver must be followed by at least one signer.`,
            );
            return false;
          }
        }
      }
    }

    if (this.state.currentStep === 1) {
      if (!this._validateFieldsStep()) return false;
    }

    return true;
  };
}

// ═══════════════════════════════════════════════
// 2. BASE DIALOG WRAPPER
// ═══════════════════════════════════════════════

export default class SignDexWizardDialog extends BaseDialog {
  public selectedFile!: ISignDexSelectedFile;
  public selectedFiles?: ISignDexSelectedFile[];

  public render(el: HTMLElement): void {
    if (this.selectedFiles && this.selectedFiles.length > 0) {
      this.selectedFile = this.selectedFiles[0];
    }

    if (!this.selectedFile) {
      this.selectedFile = {
        id: "",
        name: "Document",
        size: "—",
        pageCount: "—",
        library: "Current document",
        currentVersion: "Draft",
        sender: "You",
      };
    }

    // Reuse the existing React root
    const root = (el as any)._reactRoot || createRoot(el);
    (el as any)._reactRoot = root;

    root.render(
      <SignDexWizardDialogContent
        close={() => this.close()}
        selectedFile={this.selectedFile}
        selectedFiles={this.selectedFiles}
      />,
    );
  }

  public getConfig(): IDialogConfiguration {
    return { width: 80, height: 90 }; // % of the Word window
  }

  protected onAfterClose(): void {
    // React unmount is handled when the Office dialog window unloads.
  }
}

export function getStoredPdf(): {
  name: string;
  blob: Blob;
  bytes: Uint8Array;
} | null {
  const dataUrl = localStorage.getItem("pdfBlobBase64");
  if (!dataUrl) return null;

  const b64 = dataUrl.split(",")[1] || "";
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);

  return {
    name: localStorage.getItem("pdfFileName") || "document.pdf",
    blob: new Blob([bytes], { type: "application/pdf" }),
    bytes,
  };
}
import * as React from "react";
import { Dropdown, Icon } from "@fluentui/react";

import PdfPreview from "../DocumentPreview";
import {
  FieldMarker,
  colorForRecipient,
  fieldLabel,
  roleLabel,
  standardFieldTypes,
} from "./SignDexWizardShared";
import type {
  IPageThumbnail,
  IPlacedField,
  ISignDexRecipient,
  ISignDexSelectedFile,
  SigningMode,
} from "./SignDexWizardTypes";

import { SimplePdfPreview } from "../SimplePdfPreview";

// Works whether the scss loader returns the class map directly or as `.default`
const _ps = require("../SignDexPlaceFieldsWizardDialog.module.scss");
const pfStyles: any = _ps && _ps.default ? _ps.default : _ps;

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;

export interface ISignDexPlaceFieldsStepProps {
  allFiles: ISignDexSelectedFile[];
  activeFile: ISignDexSelectedFile;
  hasMultipleFiles: boolean;
  selectedFileIndex: number;

  recipients: ISignDexRecipient[];
  activeRecipientIndex: number;

  placedFields: IPlacedField[];
  armedFieldType: IPlacedField["type"] | null;
  isFieldDisabled: (type: IPlacedField["type"], recipientId: string) => boolean;
  disabledReason: (type: IPlacedField["type"], recipientId: string) => string;

  pdfZoom: number;
  pdfCurrentPage: number;
  pdfTotalPages: number;
  pageThumbnails: IPageThumbnail[];
  signingDeadline: string;

  onSwitchFile: (index: number) => void;
  onSelectRecipient: (index: number) => void;
  onSetZoom: (zoom: number) => void;
  onSelectPage: (pageNumber: number) => void;
  onLoaded: (totalPages: number) => void;
  onThumbnailsReady: (thumbs: IPageThumbnail[]) => void;
  onPageVisibilityChange: (pageNumber: number) => void;
  onFieldDragStart: (
    e: React.DragEvent<HTMLButtonElement>,
    type: IPlacedField["type"],
  ) => void;
  onPageClick: (
    e: React.MouseEvent<HTMLDivElement>,
    pageNumber: number,
  ) => void;
  onPageDrop: (e: React.DragEvent<HTMLDivElement>, pageNumber: number) => void;
  onDragOver: (e: React.DragEvent<HTMLDivElement>) => void;
  onArmField: (type: IPlacedField["type"]) => void;
  onUpdateField: (id: string, patch: Partial<IPlacedField>) => void;
  onDeleteField: (id: string) => void;
  onDeadlineChange: (value: string) => void;

  /** "standard" hides the 21 CFR Part 11 field in the palette (same rule as the SharePoint project). */
  signingMode: SigningMode;
}

/* global localStorage, atob, Blob, Uint8Array */

// 👇 Your exact function preserved
export function getStoredPdf(): { name: string; blob: Blob; bytes: Uint8Array } | null {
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
const L: { [key: string]: React.CSSProperties } = {
  container: { display: "flex", flexDirection: "column", width: "100%", height: "100%", minHeight: 0, boxSizing: "border-box" },
  layout:    { display: "flex", flexDirection: "row", flexWrap: "nowrap", alignItems: "stretch", width: "100%", flex: "1 1 0", height: "100%", minHeight: 0, overflow: "hidden" },
  thumbs:    { flexShrink: 0, minHeight: 0, display: "flex", flexDirection: "column", overflow: "hidden" },
  thumbsList:{ flex: "1 1 0", minHeight: 0, overflowY: "auto" },
  viewer:    { flex: "1 1 0", minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column", overflow: "hidden" },
  pageScroll:{ flex: "1 1 0", minHeight: 0, display: "flex", flexDirection: "column", overflow: "hidden" },
  sidebar:   { flexShrink: 0, minHeight: 0, overflowY: "auto", boxSizing: "border-box" },
};

interface ISignDexPlaceFieldsStepState {
  /** Text while the user is typing in the page box; null = show current page. */
  pageInput: string | null;
  /** View rotation in degrees (0 / 90 / 180 / 270). Fields are hidden while rotated. */
  rotation: number;
  /** PDF viewer expanded to the full screen (or the full dialog if the browser refuses). */
  isFullscreen: boolean;
}

export default class SignDexPlaceFieldsStep extends React.Component<
  ISignDexPlaceFieldsStepProps,
  ISignDexPlaceFieldsStepState
> {
  private _viewerRef = React.createRef<HTMLDivElement>();
  /** true once the browser really entered full screen on our viewer element */
  private _inRealFullscreen = false;

  constructor(props: ISignDexPlaceFieldsStepProps) {
    super(props);
    this.state = { pageInput: null, rotation: 0, isFullscreen: false };
  }

  public componentDidMount(): void {
    document.addEventListener("fullscreenchange", this._onFullscreenChange);
    document.addEventListener("keydown", this._onKeyDown);
  }

  public componentDidUpdate(prevProps: ISignDexPlaceFieldsStepProps): void {
    // Start every document un-rotated
    if (
      prevProps.selectedFileIndex !== this.props.selectedFileIndex &&
      this.state.rotation !== 0
    ) {
      this.setState({ rotation: 0 });
    }
  }

  public componentWillUnmount(): void {
    document.removeEventListener("fullscreenchange", this._onFullscreenChange);
    document.removeEventListener("keydown", this._onKeyDown);
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => { /* ignore */ });
    }
  }

  public render(): JSX.Element {
    const {
      allFiles,
      activeFile,
      hasMultipleFiles,
      selectedFileIndex,
      recipients,
      activeRecipientIndex,
      placedFields,
      armedFieldType,
      pdfZoom,
      pdfCurrentPage,
      pdfTotalPages,
      pageThumbnails,
      signingDeadline,
    } = this.props;

    const activeRecipient = recipients[activeRecipientIndex];
    const activeRecipientId = activeRecipient ? activeRecipient.id : "";
    const totalPages = Math.max(1, pdfTotalPages || 1);
    const { isFullscreen } = this.state;

    return (
      <div className={pfStyles.placeFieldsContainer} style={L.container}>
        <div className={pfStyles.placeFieldsLayout} style={L.layout}>
          {/* COLUMN 1: PAGE THUMBNAILS */}
          <aside className={pfStyles.thumbnailsPane} style={L.thumbs}>
            <div className={pfStyles.thumbnailsHeader}>PAGES</div>
            <div className={pfStyles.thumbnailsList} style={L.thumbsList}>
              {pageThumbnails.length > 0 ? (
                pageThumbnails.map((t) => (
                  <button
                    key={t.pageNumber}
                    className={
                      t.pageNumber === pdfCurrentPage
                        ? pfStyles.thumbnailActive
                        : pfStyles.thumbnail
                    }
                    onClick={() => this.props.onSelectPage(t.pageNumber)}
                  >
                    <img
                      src={t.dataUrl}
                      alt={`Page ${t.pageNumber}`}
                      className={pfStyles.thumbnailImg}
                    />
                    <div className={pfStyles.thumbnailLabel}>
                      {t.pageNumber}
                    </div>
                  </button>
                ))
              ) : (
                <div className={pfStyles.thumbnailsHint}>Loading…</div>
              )}
            </div>
          </aside>

          {/* COLUMN 2: PDF VIEWER */}
          <div
            ref={this._viewerRef}
            className={`${pfStyles.pdfViewerPane} ${
              isFullscreen ? pfStyles.pdfViewerPaneFullscreen : ""
            }`}
            style={L.viewer}
          >
            <div className={pfStyles.pdfToolbar}>
              {/* LEFT: page navigation  ‹  [ 1 ] / 5  › */}
              <div className={pfStyles.pdfToolbarLeft}>
                <button
                  className={pfStyles.toolbarButton}
                  title="Previous page"
                  disabled={pdfCurrentPage <= 1}
                  onClick={() => this._goToPage(pdfCurrentPage - 1)}
                >
                  <Icon iconName="ChevronLeft" />
                </button>
                <input
                  type="text"
                  inputMode="numeric"
                  className={pfStyles.pageInput}
                  title="Go to page"
                  value={
                    this.state.pageInput !== null
                      ? this.state.pageInput
                      : String(pdfCurrentPage)
                  }
                  onFocus={(e) => {
                    this.setState({ pageInput: String(pdfCurrentPage) });
                    e.currentTarget.select();
                  }}
                  onChange={(e) =>
                    this.setState({
                      pageInput: e.target.value.replace(/[^0-9]/g, ""),
                    })
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      this._commitPageInput();
                      e.currentTarget.blur();
                    } else if (e.key === "Escape") {
                      this.setState({ pageInput: null });
                      e.currentTarget.blur();
                    }
                  }}
                  onBlur={this._commitPageInput}
                />
                <span className={pfStyles.pageTotal}>/ {totalPages}</span>
                <button
                  className={pfStyles.toolbarButton}
                  title="Next page"
                  disabled={pdfCurrentPage >= totalPages}
                  onClick={() => this._goToPage(pdfCurrentPage + 1)}
                >
                  <Icon iconName="ChevronRight" />
                </button>
              </div>

              <div className={pfStyles.pdfToolbarCenter}>
                {this.state.rotation !== 0 ? (
                  <span style={{ fontSize: 12, color: "#605e5c" }}>
                    Rotated view – fields are hidden.{" "}
                    <a
                      href="#"
                      style={{ color: "#2563eb" }}
                      onClick={(e) => {
                        e.preventDefault();
                        this.setState({ rotation: 0 });
                      }}
                    >
                      Reset rotation
                    </a>
                  </span>
                ) : isFullscreen && armedFieldType ? (
                  <span className={pfStyles.fullscreenHint}>
                    Click on the page to place:{" "}
                    <strong>{fieldLabel(armedFieldType)}</strong>
                  </span>
                ) : null}
              </div>

              {/* RIGHT: rotate · zoom out · 100% · zoom in · full screen */}
              <div className={pfStyles.pdfToolbarRight}>
                <button
                  className={pfStyles.toolbarButton}
                  title="Rotate clockwise"
                  onClick={() =>
                    this.setState((prev) => ({
                      rotation: (prev.rotation + 90) % 360,
                    }))
                  }
                >
                  <Icon iconName="Refresh" />
                </button>
                <button
                  className={pfStyles.toolbarButton}
                  title="Zoom out"
                  disabled={pdfZoom <= MIN_ZOOM}
                  onClick={() => this._setZoom(pdfZoom - 0.1)}
                >
                  <Icon iconName="Remove" />
                </button>
                {/* click the percentage to reset zoom to 100% */}
                <span
                  className={pfStyles.zoomLabel}
                  title="Reset zoom to 100%"
                  style={{ cursor: "pointer" }}
                  onClick={() => this._setZoom(1)}
                >
                  {Math.round(pdfZoom * 100)}%
                </span>
                <button
                  className={pfStyles.toolbarButton}
                  title="Zoom in"
                  disabled={pdfZoom >= MAX_ZOOM}
                  onClick={() => this._setZoom(pdfZoom + 0.1)}
                >
                  <Icon iconName="Add" />
                </button>
                <button
                  className={pfStyles.toolbarButton}
                  title={isFullscreen ? "Exit full screen (Esc)" : "Full screen"}
                  onClick={this._toggleFullscreen}
                >
                  <Icon iconName={isFullscreen ? "BackToWindow" : "FullScreen"} />
                </button>
              </div>
            </div>

            <div className={pfStyles.pdfPageScroll} style={L.pageScroll}>
              {(() => {
                const storedPdf = getStoredPdf();
                if (storedPdf) {
                  // 👇 Use the raw Data URL, not a Blob URL
                  const dataUrl = localStorage.getItem("pdfBlobBase64") || "";
                  return (
                    <PdfPreview
                      key={`stored-pdf-${selectedFileIndex}`}
                      fileRef={dataUrl} // 👈 Pass the Data URL directly
                      siteUrl=""
                      fileName={storedPdf.name}
                      pageNumber={pdfCurrentPage}
                      mode="continuous"
                      zoom={pdfZoom}
                      rotation={this.state.rotation}
                      onLoaded={this.props.onLoaded}
                      onThumbnailsReady={this.props.onThumbnailsReady}
                      onPageVisibilityChange={this.props.onPageVisibilityChange}
                      renderPageOverlay={this._renderPageOverlay}
                    />
                  );
                }

                if (activeFile.fileRef && activeFile.siteUrl) {
                  return (
                    <PdfPreview
                      key={`${selectedFileIndex}-${activeFile.fileRef}`}
                      fileRef={activeFile.fileRef}
                      siteUrl={activeFile.siteUrl}
                      fileName={activeFile.name}
                      pageNumber={pdfCurrentPage}
                      mode="continuous"
                      zoom={pdfZoom}
                      rotation={this.state.rotation}
                      onLoaded={this.props.onLoaded}
                      onThumbnailsReady={this.props.onThumbnailsReady}
                      onPageVisibilityChange={this.props.onPageVisibilityChange}
                      renderPageOverlay={this._renderPageOverlay}
                    />
                  );
                }

                return (
                  <div className={pfStyles.pdfPlaceholder}>
                    <Icon iconName="PDF" className={pfStyles.pdfPlaceholderIcon} />
                    <div className={pfStyles.pdfPlaceholderText}>Preview not available</div>
                  </div>
                );
              })()}
            </div>
          </div>

          {/* COLUMN 3: SIDEBAR */}
          <aside className={pfStyles.placeFieldsSidebar} style={L.sidebar}>
            <div className={pfStyles.sidebarSection}>
              <div className={pfStyles.sectionHeader}>PREPARE DOCUMENT</div>

              <div className={pfStyles.sectionSubheader}>ATTACHED DOCUMENT</div>

              {hasMultipleFiles ? (
                <>
                  <Dropdown
                    selectedKey={String(selectedFileIndex)}
                    onChange={(_, opt) => {
                      if (!opt) return;
                      this.props.onSwitchFile(Number(opt.key));
                    }}
                    options={allFiles.map((f, i) => ({
                      key: String(i),
                      text: f.name,
                      data: { fullName: f.name },
                    }))}
                    onRenderOption={(option) =>
                      option ? (
                        <span
                          title={String(option.data?.fullName || option.text)}
                        >
                          {option.text}
                        </span>
                      ) : null
                    }
                    onRenderTitle={(options) =>
                      options && options[0] ? (
                        <span
                          title={String(
                            options[0].data?.fullName || options[0].text,
                          )}
                        >
                          {options[0].text}
                        </span>
                      ) : null
                    }
                    styles={{
                      root: { width: "100%", maxWidth: "100%", marginBottom: 8 },
                      title: { height: 34, lineHeight: "32px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
                      dropdown: { width: "100%", maxWidth: "100%" },
                      dropdownItem: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", display: "block", maxWidth: "100%" },
                      dropdownItemSelected: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", display: "block", maxWidth: "100%" },
                      callout: { maxWidth: "100%" },
                    }}
                  />
                  <div className={pfStyles.attachedFile} title={activeFile.name}>
                    <div className={pfStyles.attachedFileIconBox}>
                      <Icon iconName="PDF" className={pfStyles.attachedFileIcon} />
                    </div>
                    <div className={pfStyles.attachedFileMeta}>
                      <div className={pfStyles.attachedFileName} title={activeFile.name}>
                        {activeFile.name}
                      </div>
                      <div className={pfStyles.attachedFileSize}>{activeFile.size}</div>
                    </div>
                  </div>
                </>
              ) : (
                <div className={pfStyles.attachedFile} title={activeFile.name}>
                  <div className={pfStyles.attachedFileIconBox}>
                    <Icon iconName="PDF" className={pfStyles.attachedFileIcon} />
                  </div>
                  <div className={pfStyles.attachedFileMeta}>
                    <div className={pfStyles.attachedFileName} title={activeFile.name}>
                      {activeFile.name}
                    </div>
                    <div className={pfStyles.attachedFileSize}>{activeFile.size}</div>
                  </div>
                </div>
              )}

              <div className={pfStyles.sectionSubheader}>RECIPIENT SELECTION</div>
              <div className={pfStyles.sectionHint}>
                Select a recipient to place their assigned fields.
              </div>

              <Dropdown
                selectedKey={activeRecipientId}
                onChange={(_, option) => {
                  const idx = recipients.findIndex((r) => r.id === option?.key);
                  if (idx >= 0) this.props.onSelectRecipient(idx);
                }}
                options={recipients.map((r, idx) => ({
                  key: r.id,
                  text: `${idx + 1}. ${r.fullName || `Recipient ${idx + 1}`}`,
                }))}
                onRenderOption={(option) => {
                  if (!option) return null;
                  const color = colorForRecipient(recipients, String(option.key));
                  return (
                    <div className={pfStyles.recipientDropdownOption}>
                      <span className={pfStyles.recipientDropdownOptionDot} style={{ background: color }} />
                      <span className={pfStyles.recipientDropdownOptionText}>{option.text}</span>
                    </div>
                  );
                }}
                onRenderTitle={(options) => {
                  const opt = options && options[0];
                  if (!opt) return null;
                  const color = colorForRecipient(recipients, String(opt.key));
                  return (
                    <div className={pfStyles.recipientDropdownOption}>
                      <span className={pfStyles.recipientDropdownOptionDot} style={{ background: color }} />
                      <span className={pfStyles.recipientDropdownOptionText}>{opt.text}</span>
                    </div>
                  );
                }}
                styles={{ root: { width: "100%", marginBottom: 12 }, title: { height: 34, lineHeight: "32px" }, dropdown: { width: "100%" } }}
              />

              {activeRecipient?.role !== "ReceivesACopy" && (
                <>
                  <div className={pfStyles.sectionSubheader}>STANDARD FIELDS</div>
                  {this._renderFieldPalette(activeRecipient)}
                  <div className={pfStyles.fieldHint}>
                    {armedFieldType
                      ? `Click on the document to place the ${fieldLabel(armedFieldType)} field.`
                      : "Click a field, then click on the document. You can also drag a field."}
                  </div>
                </>
              )}

              {activeRecipient?.role === "ReceivesACopy" && (
                <>
                  <div className={pfStyles.sectionSubheader}>STANDARD FIELDS</div>
                  {this._renderFieldPalette(activeRecipient)}
                </>
              )}
            </div>

            <div className={pfStyles.sidebarSection}>
              <div className={pfStyles.sectionHeader}>SENDING SUMMARY</div>
              <div className={pfStyles.summaryRow}>
                <span>Recipients</span>
                <strong>{recipients.length}</strong>
              </div>
              <div className={pfStyles.summaryRow}>
                <span>Fields placed</span>
                <strong>{placedFields.length}</strong>
              </div>
            </div>

            <div className={pfStyles.sidebarSection}>
              <div className={pfStyles.sectionHeader}>
                <Icon iconName="Health" className={pfStyles.sectionHeaderIcon} />
                WORKFLOW PROGRESS
              </div>
              <div className={pfStyles.workflowTimeline}>
                {recipients.map((r, idx) => {
                  const isActive = idx === activeRecipientIndex;
                  const color = colorForRecipient(recipients, r.id);
                  return (
                    <div key={r.id} className={pfStyles.workflowItem}>
                      <div className={pfStyles.workflowRail}>
                        <div className={pfStyles.workflowCircle} style={{ borderColor: color, background: isActive ? color : "#ffffff" }} />
                        {idx < recipients.length - 1 && <div className={pfStyles.workflowLine} />}
                      </div>
                      <div className={pfStyles.workflowContent} onClick={() => this.props.onSelectRecipient(idx)}>
                        <div className={pfStyles.workflowName}>
                          <span className={pfStyles.workflowIndex}>#{idx + 1}</span>{" "}
                          {r.fullName || `Recipient ${idx + 1}`}
                        </div>
                        <div className={`${pfStyles.workflowRoleChip} ${r.role === "NeedsToSign" ? pfStyles.workflowRoleChipSign : r.role === "NeedsToApprove" ? pfStyles.workflowRoleChipApprove : pfStyles.workflowRoleChipCopy}`}>
                          {roleLabel(r.role)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className={pfStyles.sidebarSection}>
              <div className={pfStyles.sectionHeader}>SIGNING DEADLINE</div>
              <div className={pfStyles.deadlineHint}>
                This document will be automatically voided if not fully signed by this date.
              </div>
              <input type="date" className={pfStyles.deadlineInput} value={signingDeadline} onChange={(e) => this.props.onDeadlineChange(e.target.value)} />
              <button className={pfStyles.updateDeadlineButton}>Update Deadline</button>
            </div>
          </aside>
        </div>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────
  // Toolbar helpers
  // ─────────────────────────────────────────────────────────────
  private _goToPage = (page: number): void => {
    const total = Math.max(1, this.props.pdfTotalPages || 1);
    const safe = Math.min(total, Math.max(1, page));
    this.props.onSelectPage(safe);
  };

  private _commitPageInput = (): void => {
    const { pageInput } = this.state;
    this.setState({ pageInput: null });
    if (pageInput === null || pageInput === "") return;
    const n = parseInt(pageInput, 10);
    if (isNaN(n)) return;
    this._goToPage(n);
  };

  private _setZoom = (zoom: number): void => {
    const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(zoom * 10) / 10));
    this.props.onSetZoom(clamped);
  };

  // ─────────────────────────────────────────────────────────────
  // Full screen
  //   1. Expands the PDF viewer over the whole dialog.
  //   2. Also asks the browser for real full screen. Some hosts (an Office
  //      dialog iframe without the "fullscreen" permission) refuse; in that
  //      case the expanded view from step 1 simply stays.
  // ─────────────────────────────────────────────────────────────
  private _toggleFullscreen = (): void => {
    if (this.state.isFullscreen) {
      this._exitFullscreen();
    } else {
      this._enterFullscreen();
    }
  };

  private _enterFullscreen = (): void => {
    this.setState({ isFullscreen: true });

    const el = this._viewerRef.current;
    if (el && typeof el.requestFullscreen === "function") {
      try {
        const result = el.requestFullscreen() as Promise<void> | undefined;
        if (result && typeof result.catch === "function") {
          result.catch(() => { /* not permitted here: keep the expanded view */ });
        }
      } catch {
        /* ignore */
      }
    }
  };

  private _exitFullscreen = (): void => {
    this._inRealFullscreen = false;
    this.setState({ isFullscreen: false });
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => { /* ignore */ });
    }
  };

  /** Browser entered / left real full screen (Esc and F11 also end up here). */
  private _onFullscreenChange = (): void => {
    if (document.fullscreenElement && document.fullscreenElement === this._viewerRef.current) {
      this._inRealFullscreen = true;
      return;
    }
    if (!document.fullscreenElement && this._inRealFullscreen) {
      this._inRealFullscreen = false;
      this.setState({ isFullscreen: false });
    }
  };

  /** Esc leaves the expanded view when the browser is not in real full screen. */
  private _onKeyDown = (e: KeyboardEvent): void => {
    if (e.key === "Escape" && this.state.isFullscreen && !document.fullscreenElement) {
      this.setState({ isFullscreen: false });
    }
  };

  /**
   * Called by PdfPreview for each page in continuous mode.
   * Returns a per-page overlay containing field markers, plus
   * click/drop handlers scoped to that page.
   */
  private _renderPageOverlay = (pageNumber: number): React.ReactNode => {
    const { placedFields, selectedFileIndex, recipients } = this.props;
    const fieldsOnThisPage = placedFields.filter(
      (f) => f.fileIndex === selectedFileIndex && f.page === pageNumber,
    );
    return (
      <div
        className={pfStyles.pageOverlay}
        data-page={pageNumber}
        onClick={(e) => this.props.onPageClick(e, pageNumber)}
        onDrop={(e) => this.props.onPageDrop(e, pageNumber)}
        onDragOver={this.props.onDragOver}
      >
        {fieldsOnThisPage.map((field) => (
          <FieldMarker
            key={field.id}
            field={field}
            color={colorForRecipient(recipients, field.recipientId)}
            recipientName={recipients.find((r) => r.id === field.recipientId)?.fullName || "Recipient"}
            label={fieldLabel(field.type)}
            onUpdate={this.props.onUpdateField}
            onDelete={this.props.onDeleteField}
          />
        ))}
      </div>
    );
  };

  private _renderFieldPalette(recipient: ISignDexRecipient | undefined): JSX.Element {
    if (!recipient) {
      return <div className={pfStyles.fieldHint}>No recipient selected.</div>;
    }
    if (recipient.role === "ReceivesACopy") {
      return (
        <div className={pfStyles.receivesCopyNotice}>
          <Icon iconName="Info" className={pfStyles.receivesCopyNoticeIcon} />
          <div>
            <div className={pfStyles.receivesCopyNoticeTitle}>Receives a Copy</div>
            <div className={pfStyles.receivesCopyNoticeText}>
              This recipient will receive a copy of the document for information purposes only. No fields are required.
            </div>
          </div>
        </div>
      );
    }

    // 1. All standard fields
    const all = standardFieldTypes();

    // 2. Standard mode: hide "21 CFR Part 11" (only shown in 21 CFR Part 11 mode)
    const availableFields = all.filter((f) => {
      if (f.type === "cfr11") {
        return this.props.signingMode === "cfr11";
      }
      return true;
    });

    // 3. Approvers cannot place signature / initial / cfr11 fields
    let fields = availableFields;
    if (recipient.role === "NeedsToApprove") {
      fields = availableFields.filter(
        (f) => f.type !== "signature" && f.type !== "cfr11" && f.type !== "initial",
      );
    }

    return (
      <div
        className={pfStyles.fieldPalette}
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
          gap: 8,
        }}
      >
        {fields.map((f) => {
          const disabled = this.props.isFieldDisabled(f.type, recipient.id);
          const armed = this.props.armedFieldType === f.type;
          return (
            <button
              key={f.type}
              className={disabled ? pfStyles.fieldPaletteButtonDisabled : armed ? pfStyles.fieldPaletteButtonArmed : pfStyles.fieldPaletteButton}
              style={{ width: "100%", minWidth: 0 }}
              onClick={() => {
                if (disabled) return;
                this.props.onArmField(f.type);
              }}
              disabled={disabled}
              draggable={!disabled}
              onDragStart={(e) => {
                if (disabled) {
                  e.preventDefault();
                  return;
                }
                this.props.onFieldDragStart(e, f.type);
              }}
              title={disabled ? this.props.disabledReason(f.type, recipient.id) : `Place ${f.label}`}
            >
              <Icon iconName={f.icon} className={pfStyles.fieldPaletteIcon} />
              <span>{f.label}</span>
            </button>
          );
        })}
      </div>
    );
  }
}
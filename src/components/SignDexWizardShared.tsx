import * as React from "react";
import { TextField, Dropdown, Icon } from "@fluentui/react";
import type { IDropdownOption } from "@fluentui/react";

import { SignDexApiService } from "../SignDexApiService";
import type {
  IPlacedField,
  ISignDexGroup,
  ISignDexRecipient,
  SignOrderMode,
} from "./SignDexWizardTypes";

// Works whether the scss loader returns the class map directly or as `.default`
const _rs = require("../SignDexRecipientWizardDialog.module.scss");
const recipientStyles: any = _rs && _rs.default ? _rs.default : _rs;
const _ps = require("../SignDexPlaceFieldsWizardDialog.module.scss");
const pfStyles: any = _ps && _ps.default ? _ps.default : _ps;

// ═══════════════════════════════════════════════
// RECIPIENT CARD (drag handle, trash icon, group support)
// ═══════════════════════════════════════════════

export interface IRecipientCardProps {
  index: number;
  recipient: ISignDexRecipient;
  allRecipients: ISignDexRecipient[];
  canMove: boolean;
  canRemove: boolean;
  showNumber: boolean;
  canApprove: boolean;
  onUpdate: (id: string, patch: Partial<ISignDexRecipient>) => void;
  onMoveRecipient: (dragIndex: number, hoverIndex: number) => void;
  onRemove: (id: string) => void;
  groups?: ISignDexGroup[];
  groupsLoading?: boolean;
}

export class RecipientCard extends React.Component<
  IRecipientCardProps,
  { isDragging: boolean }
> {
  private _nameRef = React.createRef<HTMLInputElement>();
  private _emailRef = React.createRef<HTMLInputElement>();
  private _dragItem = React.createRef<HTMLDivElement>();

  constructor(props: IRecipientCardProps) {
    super(props);
    this.state = { isDragging: false };
  }

  public componentDidMount(): void {
    if (this.props.index === 0 && this._nameRef.current) {
      setTimeout(() => {
        this._nameRef.current?.focus();
      }, 150);
    }
  }

  public shouldComponentUpdate(
    nextProps: IRecipientCardProps,
    nextState: { isDragging: boolean },
  ): boolean {
    return (
      nextProps.recipient !== this.props.recipient ||
      nextProps.index !== this.props.index ||
      nextProps.canMove !== this.props.canMove ||
      nextProps.canRemove !== this.props.canRemove ||
      nextProps.showNumber !== this.props.showNumber ||
      nextProps.canApprove !== this.props.canApprove ||
      nextState.isDragging !== this.state.isDragging ||
      nextProps.groups !== this.props.groups ||
      nextProps.groupsLoading !== this.props.groupsLoading ||
      this._usedGroupKey(nextProps) !== this._usedGroupKey(this.props)
    );
  }

  // Groups already chosen by the other rows (the same group can't be picked twice)
  private _usedGroupKey(props: IRecipientCardProps): string {
    return props.allRecipients
      .filter((r) => r.id !== props.recipient.id && r.groupId)
      .map((r) => r.groupId)
      .join("|");
  }

  // ─── Drag handlers ───
  private _onDragStart = (e: React.DragEvent<HTMLDivElement>): void => {
    if (!this.props.canMove) {
      e.preventDefault();
      return;
    }
    this.setState({ isDragging: true });
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", this.props.index.toString());
    // show the whole card as the drag preview, not just the handle
    if (this._dragItem.current) {
      e.dataTransfer.setDragImage(this._dragItem.current, 20, 20);
    }
    setTimeout((): void => {
      if (this._dragItem.current) this._dragItem.current.style.opacity = "0.5";
    }, 0);
  };

  private _onDragEnd = (): void => {
    this.setState({ isDragging: false });
    if (this._dragItem.current) this._dragItem.current.style.opacity = "1";
  };

  private _onDragOver = (e: React.DragEvent<HTMLDivElement>): void => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  };

  private _onDrop = (e: React.DragEvent<HTMLDivElement>): void => {
    e.preventDefault();
    const dragIndex = parseInt(e.dataTransfer.getData("text/plain"), 10);
    const hoverIndex = this.props.index;
    if (isNaN(dragIndex) || dragIndex === hoverIndex) return;
    this.props.onMoveRecipient(dragIndex, hoverIndex);
  };

  public render(): JSX.Element {
    const { recipient, index, canMove, canRemove } = this.props;

    return (
      <div
        className={`${recipientStyles.recipientCard} ${
          this.state.isDragging ? recipientStyles.recipientCardDragging : ""
        }`}
        onDragOver={this._onDragOver}
        onDrop={this._onDrop}
        ref={this._dragItem}
      >
        {/* Drag handle: greyed out until signing order is on */}
        <div
          className={`${recipientStyles.dragHandleCol} ${
            canMove ? "" : recipientStyles.dragHandleColDisabled
          }`}
          draggable={canMove}
          onDragStart={this._onDragStart}
          onDragEnd={this._onDragEnd}
          title={
            canMove ? "Drag to reorder" : "Turn on signing order to reorder"
          }
        >
          <span className={recipientStyles.dragGrip} />
        </div>

        <div className={recipientStyles.recipientBody}>
          <div className={recipientStyles.recipientHeader}>
            {this.props.showNumber && (
              <span className={recipientStyles.recipientBadge}>
                {index + 1}
              </span>
            )}
            <span className={recipientStyles.recipientTitle}>
              Recipient {this.props.showNumber ? index + 1 : ""}
            </span>

            {canRemove && (
              <div className={recipientStyles.recipientActions}>
                <button
                  className={recipientStyles.linkButton}
                  onClick={() => this.props.onRemove(recipient.id)}
                  title="Remove recipient"
                  type="button"
                >
                  <Icon iconName="Cancel" />
                </button>
              </div>
            )}
          </div>

          <div className={recipientStyles.recipientRow}>
            {recipient.kind === "group" ? (
              this._renderGroupFields()
            ) : (
              <>
                <TextField
                  label="Full name"
                  placeholder="e.g. Michael Reyes"
                  value={recipient.fullName}
                  onChange={this._onNameChange}
                  required
                  componentRef={this._nameRef as any}
                  autoComplete="off"
                />
                <TextField
                  label="Email address"
                  type="email"
                  placeholder="name@example.com"
                  value={recipient.email}
                  onChange={this._onEmailChange}
                  required
                  componentRef={this._emailRef as any}
                  autoComplete="off"
                  errorMessage={
                    recipient.email &&
                    recipient.email.includes("@") &&
                    this.props.allRecipients.some(
                      (r) =>
                        r.id !== recipient.id &&
                        r.email.trim().toLowerCase() ===
                          recipient.email.trim().toLowerCase(),
                    )
                      ? "This email is already used by another recipient."
                      : undefined
                  }
                />
                <Dropdown
                  label="Role"
                  selectedKey={recipient.role}
                  onChange={this._onRoleChange}
                  options={[
                    { key: "NeedsToSign", text: "Needs to Sign" },
                    ...(this.props.canApprove
                      ? [{ key: "NeedsToApprove", text: "Needs to Approve" }]
                      : []),
                    { key: "ReceivesACopy", text: "Receives a Copy" },
                  ]}
                />
              </>
            )}
          </div>

          <div className={recipientStyles.roleHint}>
            {recipient.kind === "group" ? (
              recipient.groupId ? (
                `${recipient.quorum || 0} of ${recipient.memberCount || 0} members ${
                  recipient.role === "NeedsToApprove"
                    ? "must approve"
                    : "must sign"
                } this step.`
              ) : (
                "Choose a group and how many of its members must complete this step."
              )
            ) : (
              <>
                {recipient.role === "NeedsToSign" && "Must sign the document."}
                {recipient.role === "NeedsToApprove" &&
                  "Must approve before signing begins. Approvers cannot be the last recipient."}
                {recipient.role === "ReceivesACopy" &&
                  "Receives a copy — no action required."}
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  private _onNameChange = (
    _ev: React.FormEvent<HTMLInputElement | HTMLTextAreaElement>,
    value?: string,
  ): void => {
    this.props.onUpdate(this.props.recipient.id, { fullName: value || "" });
  };

  private _onEmailChange = (
    _ev: React.FormEvent<HTMLInputElement | HTMLTextAreaElement>,
    value?: string,
  ): void => {
    this.props.onUpdate(this.props.recipient.id, { email: value || "" });
  };

  private _onRoleChange = (
    _ev: React.FormEvent<HTMLDivElement>,
    option?: { key: string | number },
  ): void => {
    this.props.onUpdate(this.props.recipient.id, {
      role: String(option?.key || "NeedsToSign"),
    });
  };

  private _renderGroupFields(): JSX.Element {
    const { recipient, groups, groupsLoading } = this.props;
    const used = this.props.allRecipients
      .filter((r) => r.id !== recipient.id && r.groupId)
      .map((r) => r.groupId);

    return (
      <>
        <Dropdown
          label="Group"
          required
          placeholder={
            groupsLoading
              ? "Loading groups…"
              : groups && groups.length
                ? "Select Group"
                : "No groups available"
          }
          disabled={!!groupsLoading || !groups || groups.length === 0}
          selectedKey={recipient.groupId || null}
          onChange={this._onGroupChange}
          options={(groups || []).map((g) => ({
            key: g.id,
            text: `${g.name} (${g.memberCount} ${g.memberCount === 1 ? "Member" : "Members"})`,
            disabled: used.indexOf(g.id) >= 0,
          }))}
        />

        <div>
          <label
            style={{
              display: "block",
              fontSize: 14,
              fontWeight: 600,
              padding: "5px 0",
            }}
          >
            Quorum
          </label>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              height: 32,
            }}
          >
            <input
              type="number"
              min={1}
              max={recipient.memberCount || 1}
              value={recipient.quorum === undefined ? "" : recipient.quorum}
              disabled={!recipient.groupId}
              onChange={this._onQuorumChange}
              style={{
                width: 80,
                height: 32,
                boxSizing: "border-box",
                padding: "0 8px",
                border: "1px solid #8a8886",
                borderRadius: 2,
                fontSize: 14,
                fontFamily: "inherit",
              }}
            />
            <span style={{ fontSize: 12, color: "#605e5c" }}>
              {recipient.groupId
                ? `of ${recipient.memberCount || 0} members`
                : "Select a group first"}
            </span>
          </div>
        </div>

        <Dropdown
          label="Role"
          selectedKey={recipient.role}
          onChange={this._onRoleChange}
          options={[
            { key: "NeedsToSign", text: "Needs to Sign" },
            ...(this.props.canApprove
              ? [{ key: "NeedsToApprove", text: "Needs to Approve" }]
              : []),
          ]}
        />
      </>
    );
  }

  private _onGroupChange = (
    _ev: React.FormEvent<HTMLDivElement>,
    option?: IDropdownOption,
  ): void => {
    const g = (this.props.groups || []).filter(
      (x) => x.id === String(option?.key),
    )[0];
    if (!g) return;
    this.props.onUpdate(this.props.recipient.id, {
      groupId: g.id,
      groupName: g.name,
      fullName: g.name, // so Place Fields shows the group's name
      memberCount: g.memberCount,
      quorum: g.memberCount > 0 ? 1 : 0,
    });
  };

  private _onQuorumChange = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const max = this.props.recipient.memberCount || 0;
    if (e.target.value === "") {
      this.props.onUpdate(this.props.recipient.id, { quorum: undefined });
      return;
    }
    const n = parseInt(e.target.value, 10);
    const clamped = isNaN(n) ? 0 : Math.max(0, Math.min(max, n));
    this.props.onUpdate(this.props.recipient.id, { quorum: clamped });
  };
}

// ═══════════════════════════════════════════════
// FIELD MARKER
// ═══════════════════════════════════════════════

export interface IFieldMarkerProps {
  field: IPlacedField;
  color: string;
  recipientName: string;
  label: string;
  onUpdate: (id: string, patch: Partial<IPlacedField>) => void;
  onDelete: (id: string) => void;
}

// Smallest size a placed field can be resized to, as a % of the page.
const MIN_FIELD_WIDTH_PCT = 5;
const MIN_FIELD_HEIGHT_PCT = 3;

export class FieldMarker extends React.Component<IFieldMarkerProps, {}> {
  private _isDragging = false;
  private _isResizing = false;
  private _startX = 0;
  private _startY = 0;
  private _startFieldX = 0;
  private _startFieldY = 0;
  private _startWidth = 0;
  private _startHeight = 0;
  private _pageRect: DOMRect | null = null;

  public render(): JSX.Element {
    const { field, color, recipientName, label } = this.props;

    return (
      <div
        className={pfStyles.fieldMarker}
        style={{
          left: `${field.x}%`,
          top: `${field.y}%`,
          width: `${field.width}%`,
          height: `${field.height}%`,
          borderColor: color,
          background: "rgba(255, 255, 255, 0.5)",
          minWidth: 0,
          minHeight: 0,
          boxSizing: "border-box",
        }}
        onMouseDown={this._onMarkerMouseDown}
      >
        <div
          className={pfStyles.fieldMarkerTag}
          style={{
            color: color,
            borderColor: "darkgray",
            background: "#ffffff",
          }}
        >
          {recipientName}
        </div>

        <div
          className={pfStyles.fieldMarkerClose}
          onMouseDown={(e) => {
            e.stopPropagation();
            e.preventDefault();
            this.props.onDelete(field.id);
          }}
          title="Remove field"
        >
          <Icon iconName="Cancel" />
        </div>

        <div
          className={pfStyles.fieldMarkerContent}
          style={{ overflow: "hidden", minWidth: 0, minHeight: 0 }}
        >
          <div
            className={pfStyles.fieldMarkerLabel}
            style={{
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {label}
          </div>
          {field.type === "cfr11" && (
            <div className={pfStyles.fieldMarkerSubLabel}>
              Signature · Name · Email · Reason
            </div>
          )}
        </div>

        <div
          className={pfStyles.fieldMarkerResize}
          onMouseDown={this._onResizeMouseDown}
        />
      </div>
    );
  }

  private _onMarkerMouseDown = (e: React.MouseEvent<HTMLDivElement>): void => {
    const target = e.target as HTMLElement;
    if (target.className.indexOf(pfStyles.fieldMarkerClose) !== -1) return;
    if (target.className.indexOf(pfStyles.fieldMarkerResize) !== -1) return;

    e.preventDefault();
    e.stopPropagation();

    const container = (e.currentTarget as HTMLElement).parentElement;
    if (!container) return;
    this._pageRect = container.getBoundingClientRect();

    this._isDragging = true;
    this._startX = e.clientX;
    this._startY = e.clientY;
    this._startFieldX = this.props.field.x;
    this._startFieldY = this.props.field.y;

    document.addEventListener("mousemove", this._onMove);
    document.addEventListener("mouseup", this._onMoveEnd);
  };

  private _onMove = (e: MouseEvent): void => {
    if (!this._isDragging || !this._pageRect) return;

    const dxPct = ((e.clientX - this._startX) / this._pageRect.width) * 100;
    const dyPct = ((e.clientY - this._startY) / this._pageRect.height) * 100;

    const newX = Math.max(
      0,
      Math.min(100 - this.props.field.width, this._startFieldX + dxPct),
    );
    const newY = Math.max(
      0,
      Math.min(100 - this.props.field.height, this._startFieldY + dyPct),
    );

    this.props.onUpdate(this.props.field.id, { x: newX, y: newY });
  };

  private _onMoveEnd = (): void => {
    this._isDragging = false;
    this._pageRect = null;
    document.removeEventListener("mousemove", this._onMove);
    document.removeEventListener("mouseup", this._onMoveEnd);
  };

  private _onResizeMouseDown = (e: React.MouseEvent<HTMLDivElement>): void => {
    e.preventDefault();
    e.stopPropagation();

    const container = (e.currentTarget as HTMLElement).parentElement
      ?.parentElement;
    if (!container) return;
    this._pageRect = container.getBoundingClientRect();

    this._isResizing = true;
    this._startX = e.clientX;
    this._startY = e.clientY;
    this._startWidth = this.props.field.width;
    this._startHeight = this.props.field.height;

    document.addEventListener("mousemove", this._onResizeMove);
    document.addEventListener("mouseup", this._onResizeEnd);
  };

  private _onResizeMove = (e: MouseEvent): void => {
    if (!this._isResizing || !this._pageRect) return;

    const dxPct = ((e.clientX - this._startX) / this._pageRect.width) * 100;
    const dyPct = ((e.clientY - this._startY) / this._pageRect.height) * 100;

    const newWidth = Math.max(
      MIN_FIELD_WIDTH_PCT,
      Math.min(100 - this.props.field.x, this._startWidth + dxPct),
    );
    const newHeight = Math.max(
      MIN_FIELD_HEIGHT_PCT,
      Math.min(100 - this.props.field.y, this._startHeight + dyPct),
    );

    this.props.onUpdate(this.props.field.id, {
      width: newWidth,
      height: newHeight,
    });
  };

  private _onResizeEnd = (): void => {
    this._isResizing = false;
    this._pageRect = null;
    document.removeEventListener("mousemove", this._onResizeMove);
    document.removeEventListener("mouseup", this._onResizeEnd);
  };
}

// ═══════════════════════════════════════════════
// PURE HELPERS (no this.state access)
// ═══════════════════════════════════════════════

export function roleLabel(role: string): string {
  switch (role) {
    case "NeedsToSign":
      return "Needs to Sign";
    case "NeedsToApprove":
      return "Needs to Approve";
    case "ReceivesACopy":
      return "Receives a Copy";
    default:
      return role;
  }
}

export function fieldLabel(type: IPlacedField["type"]): string {
  const map: { [k: string]: string } = {
    signature: "Signature",
    initial: "Initials",
    name: "Name",
    text: "Text",
    dateSigned: "Date Signed",
    cfr11: "21 CFR Part 11",
  };
  return map[type] || type;
}

export function standardFieldTypes(): Array<{
  type: IPlacedField["type"];
  label: string;
  icon: string;
}> {
  return [
    { type: "signature", label: "Signature", icon: "Edit" },
    { type: "initial", label: "Initial", icon: "EditMirrored" },
    { type: "name", label: "Name", icon: "Contact" },
    { type: "text", label: "Text", icon: "TextField" },
    { type: "dateSigned", label: "Date Signed", icon: "Calendar" },
    { type: "cfr11", label: "21 CFR Part 11", icon: "Shield" },
  ];
}

/** Field type names the SignDex server accepts (same as the SharePoint project). */
export function signDexFieldType(type: IPlacedField["type"]): string {
  switch (type) {
    case "signature":
      return "SIGNATURE";
    case "initial":
      return "INITIALS"; // was "INITIAL": rejected by the server
    case "name":
      return "NAME";
    case "text":
      return "TEXT";
    case "dateSigned":
      return "DATE"; // was "DATE_SIGNED": rejected by the server
    case "cfr11":
      return "SIGNATURE";
    default:
      return "TEXT";
  }
}

export function getFileTypeLabel(ext: string): string {
  const map: { [key: string]: string } = {
    pdf: "PDF",
    doc: "DOC",
    docx: "DOC",
    xls: "XLS",
    xlsx: "XLS",
    ppt: "PPT",
    pptx: "PPT",
    txt: "TXT",
    zip: "ZIP",
    jpg: "IMG",
    jpeg: "IMG",
    png: "IMG",
    gif: "IMG",
  };
  return map[ext] || "FILE";
}

export function colorForRecipient(
  recipients: ISignDexRecipient[],
  recipientId: string,
): string {
  const colors = ["#107c10", "#0078d4", "#d83b01", "#8e44ad", "#c239b3"];
  const idx = recipients.findIndex((r) => r.id === recipientId);
  return colors[idx % colors.length] || colors[0];
}

export function isRecipientComplete(r: ISignDexRecipient): boolean {
  if (r.kind === "group") {
    const q = r.quorum || 0;
    return !!r.groupId && q >= 1 && q <= (r.memberCount || 0);
  }
  return (
    r.fullName.trim().length > 0 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email.trim()) &&
    !!r.role
  );
}

/** Message for the first problem with a recipient row, or null if it is fine. */
export function recipientError(
  r: ISignDexRecipient,
  index: number,
): string | null {
  const label = `Recipient ${index + 1}`;
  if (r.kind === "group") {
    if (!r.groupId) return `${label}: select a group.`;
    const q = r.quorum || 0;
    if (q < 1 || q > (r.memberCount || 0)) {
      return `${label}: quorum must be between 1 and ${r.memberCount || 0}.`;
    }
    return null;
  }
  if (!r.fullName.trim()) return `${label}: enter a name.`;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email.trim())) {
    return `${label}: enter a valid email address.`;
  }
  return null;
}

// ═══════════════════════════════════════════════
// ENVELOPE PAYLOAD BUILDER
// ═══════════════════════════════════════════════

export interface IEnvelopeRecipientPayload {
  ref: string;
  email: string;
  name: string;
  role: "SIGNER" | "APPROVER" | "VIEWER";
  signingOrder: number;
  group: string;
  authType: string;
}

export interface IEnvelopeFieldPayload {
  recipientRef: string;
  type: string;
  page: number;
  positionX: number;
  positionY: number;
  width: number;
  height: number;
  documentFileIndex: number;
}

export interface IEnvelopeWorkflowPayload {
  routingOrder: number;
  groupId: string;
  quorum: number;
  description: string;
}

export interface IEnvelopeParts {
  recipients: IEnvelopeRecipientPayload[];
  fields: IEnvelopeFieldPayload[];
  workflow: IEnvelopeWorkflowPayload[];
  summary: string[]; // lines for the "sent" toast
}

function toApiRole(role: string): "SIGNER" | "APPROVER" | "VIEWER" {
  return role === "NeedsToSign"
    ? "SIGNER"
    : role === "NeedsToApprove"
      ? "APPROVER"
      : "VIEWER";
}

/**
 * Individuals: one recipient + one workflow step each (quorum 1).
 * Groups: one workflow step carrying { groupId, quorum }; fields placed for the
 * group are attached to that row.
 */
export function buildEnvelopeParts(
  recipients: ISignDexRecipient[],
  placedFields: IPlacedField[],
  signOrder: SignOrderMode,
  _groups?: ISignDexGroup[], // kept so the signature matches the SharePoint project
): IEnvelopeParts {
  const ordered = signOrder === "in_order";
  const outRecipients: IEnvelopeRecipientPayload[] = [];
  const refsByRecipient: { [id: string]: string[] } = {};
  const workflow: IEnvelopeWorkflowPayload[] = [];
  const summary: string[] = [];

  // getCurrentUserEmail only exists once SignDexApiService is copied from the SharePoint project
  const api: any = SignDexApiService;
  const senderEmail: string =
    typeof api.getCurrentUserEmail === "function"
      ? api.getCurrentUserEmail() || ""
      : "";

  recipients.forEach((r, idx) => {
    const order = ordered ? idx + 1 : 1;
    const apiRole = toApiRole(r.role);

    if (r.kind === "group") {
      const groupIdentifier = r.groupName || r.groupId || "Unknown Group";

      workflow.push({
        routingOrder: order,
        groupId: groupIdentifier,
        quorum: r.quorum || 1,
        description: "",
      });

      // Fields placed for the group attach to this row's id
      refsByRecipient[r.id] = [r.id];

      outRecipients.push({
        ref: r.id,
        email: senderEmail, // the logged-in user's email
        name: groupIdentifier,
        role: apiRole,
        signingOrder: order,
        group: groupIdentifier,
        authType: "Email",
      });

      summary.push(`${groupIdentifier} (${apiRole}, Quorum: ${r.quorum || 1})`);
    } else {
      const groupKey = `solo:${r.email}`;

      outRecipients.push({
        ref: r.id,
        email: r.email,
        name: r.fullName,
        role: apiRole,
        signingOrder: order,
        group: groupKey,
        authType: "Email",
      });

      refsByRecipient[r.id] = [r.id];

      workflow.push({
        routingOrder: order,
        groupId: groupKey,
        quorum: 1,
        description: "",
      });

      summary.push(`${r.fullName} (${apiRole})`);
    }
  });

  workflow.sort((a, b) => a.routingOrder - b.routingOrder);

  const fields: IEnvelopeFieldPayload[] = [];
  placedFields.forEach((f) => {
    const refs = refsByRecipient[f.recipientId] || [f.recipientId];
    refs.forEach((ref) =>
      fields.push({
        recipientRef: ref,
        type: signDexFieldType(f.type),
        page: f.page,
        positionX: f.x,
        positionY: f.y,
        width: f.width,
        height: f.height,
        documentFileIndex: f.fileIndex,
      }),
    );
  });

  return { recipients: outRecipients, fields, workflow, summary };
}
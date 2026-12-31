// ═══════════════════════════════════════════════════════════════════
// SignatureStatusDialog — BaseDialog version for Ribbon Add-in
// ═══════════════════════════════════════════════════════════════════

import * as React from "react";
import * as ReactDOM from "react-dom";
// ✅ Import the type normally
import { BaseDialog, IDialogConfiguration } from './dialogs/BaseDialog';

import { Icon, IconButton, Modal, Spinner, SpinnerSize } from "@fluentui/react";

import StatusFilterDropdown from "./StatusFilterDropdown";
//import styles from "./SignatureStatusDialog.module.scss";
const styles: any = require("./SignatureStatusDialog.module.scss");

import {
  SignDexApiService,
  SignDexAuthError,
  type ISignDexDocumentFilter,
  type ISignDexDocumentSort,
  type ISignDexDocumentStatus,
} from "./SignDexApiService";

import { createRoot } from 'react-dom/client';

// ─────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────
type TabKey = "action_required" | "waiting" | "completed" | "sent" | "all";

const PENDING_WINDOW_DAYS = 7;
const EXPIRING_SOON_DAYS = 2;

type ISignDexDocumentList = Awaited<
  ReturnType<typeof SignDexApiService.getDocuments>
>["data"];

interface ISignDexDocumentRecipientMini {
  id: string;
  name: string;
  email: string;
  role: string;
  signingStatus: string;
  signedAt: string | null;
  isCurrentUser?: boolean;
}

interface IStatusRow {
  id: string;
  title: string;
  status:
    | ISignDexDocumentStatus
    | "NEEDS SIGNATURE"
    | "NEEDS TO APPROVE"
    | "WAITING ON OTHERS"
    | "EXPIRES SOON"
    | "EXPIRED";
  myAction?: "sign" | "approve";
  userId: string;
  lastUpdated: string;
  createdByLabel: string;
  nextAssigneeName?: string;
  nextAssigneeRole?: string;
  participantCount?: number;
  signingOrder?: string;
}

interface IListExtras {
  senderName?: string;
  senderEmail?: string;
  currentUserIsMyTurn?: boolean;
  nextAssigneeName?: string;
  nextAssigneeRole?: string;
  participantCount?: number;
  signingOrder?: string;
  expiresAt?: string;
}

interface ITabDef {
  key: TabKey;
  label: string;
  count: number;
}

// ─────────────────────────────────────────────
// Content Props & State
// ─────────────────────────────────────────────
interface IContentProps {
  close: () => void;
  onLoginRequired?: () => void;
}

interface IContentState {
  activeTab: TabKey;
  searchText: string;
  statusFilter: string;
  page: number;
  perPage: number;
  expandedDocIds: Record<string, boolean>;
  sortKey: "" | "lastUpdated" | "createdBy" | "status";
  sortOrder: "asc" | "desc";
  documents: IStatusRow[];
  loading: boolean;
  error: string;
  total: number;
  totalPages: number;
  tabCounts: Record<TabKey, number> | null;
  detailsCache: Record<string, ISignDexDocumentRecipientMini[]>;
  detailsLoading: Record<string, boolean>;

  currentUserId: string;
  currentUserEmail: string;
  currentUserName: string;
  userDirectory: Record<string, string>;
}

// ═══════════════════════════════════════════════
// 1. CONTENT COMPONENT (The UI)
// ═══════════════════════════════════════════════
class SignatureStatusDialogContent extends React.Component<IContentProps, IContentState> {
  private _searchDebounce: number | null = null;
  private _loadSeq = 0;

  constructor(props: IContentProps) {
    super(props);
    this.state = {
      activeTab: "all",
      searchText: "",
      statusFilter: "",
      page: 1,
      perPage: 10,
      expandedDocIds: {},
      sortKey: "",
      sortOrder: "asc",
      documents: [],
      loading: false,
      error: "",
      total: 0,
      totalPages: 0,
      tabCounts: null,
      detailsCache: {},
      detailsLoading: {},
      currentUserId: "",
      currentUserEmail: "",
      currentUserName: "",
      userDirectory: {},
    };
  }

  public async componentDidMount(): Promise<void> {
    document.addEventListener("mousedown", this._onDocumentMouseDown);
    await this._bootstrap();
  }

  public componentWillUnmount(): void {
    if (this._searchDebounce !== null) {
      window.clearTimeout(this._searchDebounce);
    }
    document.removeEventListener("mousedown", this._onDocumentMouseDown);
  }

  private _bootstrap = async (): Promise<void> => {
    try {
      const user = await SignDexApiService.getSession();
      if (user) {
        this.setState({
          currentUserId: user.id,
          currentUserEmail: user.email,
          currentUserName: user.name,
        });
      } else {
        this._promptLogin();
        return;
      }
    } catch {
      this._promptLogin();
      return;
    }

    SignDexApiService.getOrgMembers()
      .then((members) => {
        const dir: Record<string, string> = {};
        members.forEach((m) => {
          const rawId = m.id.replace(/^user:/, "");
          dir[rawId] = m.name;
        });
        this.setState({ userDirectory: dir });
      })
      .catch((e) =>
        console.warn("[SignatureStatus] Directory lookup failed:", e),
      );

    await Promise.all([this._loadTabCounts(), this._loadDocuments()]);
  };

  private _promptLogin = (): void => {
    if (this.props.onLoginRequired) {
      this.props.onLoginRequired();
      return;
    }
    this.props.close();
  };

  private _onDocumentMouseDown = (e: MouseEvent): void => {
    const target = e.target as HTMLElement;
    if (
      target.closest(`.${styles.participantsPanel}`) ||
      target.closest(`.${styles.participantsSummary}`)
    ) {
      return;
    }
    this._closeAllParticipants();
  };

  private _orderLabel = (o?: string): string =>
    o ? o.charAt(0).toUpperCase() + o.slice(1).toLowerCase() : "Parallel";

  private _waitingStatus = (
    row: IStatusRow,
    recipients: ISignDexDocumentRecipientMini[],
  ): IStatusRow["status"] => {
    if (row.status !== "PENDING") return row.status;

    const mine = recipients.filter((r) => r.isCurrentUser)[0];
    const isSequential =
      (row.signingOrder || "").toUpperCase() === "SEQUENTIAL";

    if (isSequential && mine && mine.signingStatus === "SIGNED") {
      return "WAITING ON OTHERS";
    }
    return "PENDING";
  };

  private _expiryStatus = (
    deadline?: string | null,
  ): "EXPIRED" | "EXPIRES SOON" | "" => {
    if (!deadline) return "";
    const t = new Date(deadline).getTime();
    if (isNaN(t)) return "";

    const now = Date.now();
    if (t <= now) return "EXPIRED";
    if (t - now <= EXPIRING_SOON_DAYS * 24 * 60 * 60 * 1000)
      return "EXPIRES SOON";
    return "";
  };

  private _loadDocuments = async (): Promise<void> => {
    const seq = ++this._loadSeq;
    this.setState({ loading: true, error: "" });

    if (this.state.statusFilter === "status:EXPIRED") {
      this.setState({ documents: [], total: 0, totalPages: 0, loading: false });
      return;
    }

    try {
      let filter: ISignDexDocumentFilter | undefined;
      let status: ISignDexDocumentStatus | undefined;
      const dropdownKey = this.state.statusFilter;

      if (dropdownKey.startsWith("filter:")) {
        filter = dropdownKey.substring(
          "filter:".length,
        ) as ISignDexDocumentFilter;
      } else if (dropdownKey.startsWith("status:")) {
        status = dropdownKey.substring(
          "status:".length,
        ) as ISignDexDocumentStatus;
      } else {
        filter =
          this.state.activeTab === "all"
            ? undefined
            : (this.state.activeTab as ISignDexDocumentFilter);
      }

      const sort: ISignDexDocumentSort | undefined =
        this.state.sortKey === "lastUpdated"
          ? "lastUpdated"
          : this.state.sortKey === "createdBy"
            ? "createdBy"
            : undefined;

      const baseQuery = { filter, status, search: this.state.searchText };
      const senderOf = (d: unknown): string =>
        ((d as IListExtras).senderName || "").toLowerCase();

      let items: ISignDexDocumentList;
      let total = 0;
      let totalPages = 0;

      if (status === "PENDING") {
        const cutoff = Date.now() - PENDING_WINDOW_DAYS * 24 * 60 * 60 * 1000;
        let all: ISignDexDocumentList = [];
        let page = 1;
        let lastPage = 1;
        do {
          const r = await SignDexApiService.getDocuments({
            ...baseQuery,
            sort: "lastUpdated",
            order: "desc",
            page,
            perPage: 100,
          });
          if (seq !== this._loadSeq) return;
          lastPage = r.totalPages || 1;
          const chunk = r.data || [];
          all = all.concat(chunk);
          const oldest = chunk.length
            ? new Date(chunk[chunk.length - 1].updatedAt).getTime()
            : 0;
          if (chunk.length === 0 || oldest < cutoff) break;
          page++;
        } while (page <= lastPage);

        let inWindow = all.filter((d) => {
          const t = new Date(d.updatedAt).getTime();
          return !isNaN(t) && t >= cutoff;
        });

        if (
          this.state.sortKey === "lastUpdated" &&
          this.state.sortOrder === "asc"
        ) {
          inWindow = inWindow.slice().reverse();
        } else if (this.state.sortKey === "createdBy") {
          const dir = this.state.sortOrder === "asc" ? 1 : -1;
          inWindow = inWindow.slice().sort((a, b) =>
            senderOf(a) < senderOf(b)
              ? -dir
              : senderOf(a) > senderOf(b)
                ? dir
                : 0,
          );
        }

        total = inWindow.length;
        totalPages = Math.ceil(total / this.state.perPage);
        const start = (this.state.page - 1) * this.state.perPage;
        items = inWindow.slice(start, start + this.state.perPage);
      } else {
        const res = await SignDexApiService.getDocuments({
          ...baseQuery,
          sort,
          order: sort ? this.state.sortOrder : undefined,
          page: this.state.page,
          perPage: this.state.perPage,
        });
        items = res.data || [];
        total = res.total || 0;
        totalPages = res.totalPages || 0;
      }

      if (seq !== this._loadSeq) return;

      const rows: IStatusRow[] = items.map((d) => {
        const x = d as unknown as IListExtras;

        let createdByLabel = "—";
        if (x.senderName) {
          createdByLabel = x.senderName;
        } else if (x.senderEmail) {
          createdByLabel = x.senderEmail;
        } else if (d.userId) {
          if (d.userId === this.state.currentUserId) {
            createdByLabel = this.state.currentUserName || "You";
          } else if (this.state.userDirectory[d.userId]) {
            createdByLabel = this.state.userDirectory[d.userId];
          } else {
            createdByLabel = `${d.userId.substring(0, 8)}…`;
          }
        }

        let rowStatus: IStatusRow["status"] = d.status;
        if (d.status === "PENDING" && x.currentUserIsMyTurn) {
          if (x.nextAssigneeRole === "APPROVER") rowStatus = "NEEDS TO APPROVE";
          else if (x.nextAssigneeRole === "SIGNER")
            rowStatus = "NEEDS SIGNATURE";
        }

        const expiry =
          d.status === "PENDING" ? this._expiryStatus(x.expiresAt) : "";
        const myAction: IStatusRow["myAction"] =
          d.status === "PENDING" && x.currentUserIsMyTurn
            ? x.nextAssigneeRole === "APPROVER"
              ? "approve"
              : x.nextAssigneeRole === "SIGNER"
                ? "sign"
                : undefined
            : undefined;

        return {
          id: d.id,
          title: d.title || "(untitled)",
          status: expiry || rowStatus,
          myAction,
          userId: d.userId,
          lastUpdated: this._formatDate(d.updatedAt),
          createdByLabel,
          nextAssigneeName: x.nextAssigneeName,
          nextAssigneeRole: x.nextAssigneeRole,
          participantCount: x.participantCount,
          signingOrder: x.signingOrder,
        };
      });

      const isActionRequiredView =
        this.state.activeTab === "action_required" ||
        this.state.statusFilter === "filter:action_required";

      const shownRows = isActionRequiredView
        ? rows
        : rows.map((r) => {
            const cached = this.state.detailsCache[r.id];
            return cached
              ? { ...r, status: this._waitingStatus(r, cached) }
              : r;
          });

      this.setState({
        documents: shownRows,
        total,
        totalPages,
        loading: false,
      });
      void this._hydrateDetails(items, seq, isActionRequiredView);
    } catch (err) {
      if (seq !== this._loadSeq) return;
      if (
        err instanceof SignDexAuthError ||
        (err instanceof Error && err.message.includes("Not authenticated"))
      ) {
        this._promptLogin();
        return;
      }
      this.setState({
        loading: false,
        error:
          err instanceof Error ? err.message : "Failed to load documents.",
      });
    }
  };

  private _hydrateDetails = async (
    items: ISignDexDocumentList,
    seq: number,
    isActionRequiredView: boolean,
  ): Promise<void> => {
    const myEmail = (this.state.currentUserEmail || "").toLowerCase();
    const queue = items.filter((d) => !this.state.detailsCache[d.id]);

    const worker = async (): Promise<void> => {
      while (queue.length > 0) {
        if (seq !== this._loadSeq) return;
        const d = queue.shift();
        if (!d) return;

        const detail = await SignDexApiService.getDocumentDetail(d.id).catch(
          () => null,
        );
        if (!detail || seq !== this._loadSeq) continue;

        const recipients: ISignDexDocumentRecipientMini[] = (
          detail.recipients || []
        ).map((r) => ({
          id: r.id,
          name: r.name || r.email || "(unnamed)",
          email: r.email,
          role: this._roleLabel(r.role),
          signingStatus: r.signingStatus,
          signedAt: r.signedAt,
          isCurrentUser: !!(
            r.email &&
            myEmail &&
            r.email.toLowerCase() === myEmail
          ),
        }));

        const mine = detail.recipients?.find(
          (r) => r.email?.toLowerCase() === myEmail,
        );

        this.setState((prev) => ({
          detailsCache: { ...prev.detailsCache, [d.id]: recipients },
          documents: prev.documents.map((row) => {
            if (row.id !== d.id) return row;

            const expiring =
              row.status === "EXPIRED" || row.status === "EXPIRES SOON";
            if (expiring) return row;

            let status = row.status;
            let myAction = row.myAction;

            if (isActionRequiredView) {
              myAction =
                mine?.role === "APPROVER"
                  ? "approve"
                  : mine?.role === "SIGNER"
                    ? "sign"
                    : undefined;
              status =
                mine?.role === "APPROVER"
                  ? "NEEDS TO APPROVE"
                  : mine?.role === "SIGNER"
                    ? "NEEDS SIGNATURE"
                    : "PENDING";
            } else {
              status = this._waitingStatus(row, recipients);
              if (this.state.activeTab === "waiting") {
                myAction = undefined;
              }
            }

            return { ...row, status, myAction };
          }),
        }));
      }
    };

    await Promise.all([worker(), worker(), worker(), worker()]);
  };

  private _loadTabCounts = async (): Promise<void> => {
    try {
      const [ar, wait, comp, sent, all] = await Promise.all([
        SignDexApiService.getDocuments({
          filter: "action_required",
          perPage: 1,
        }),
        SignDexApiService.getDocuments({ filter: "waiting", perPage: 1 }),
        SignDexApiService.getDocuments({ filter: "completed", perPage: 1 }),
        SignDexApiService.getDocuments({ filter: "sent", perPage: 1 }),
        SignDexApiService.getDocuments({ perPage: 1 }),
      ]);

      this.setState({
        tabCounts: {
          action_required: ar.total || 0,
          waiting: wait.total || 0,
          completed: comp.total || 0,
          sent: sent.total || 0,
          all: all.total || 0,
        },
      });
    } catch (err) {
      console.warn("[SignatureStatus] Tab counts failed:", err);
    }
  };

  private _onSearchChange = (value: string): void => {
    this.setState({ searchText: value, page: 1 });
    if (this._searchDebounce !== null) {
      window.clearTimeout(this._searchDebounce);
    }
    this._searchDebounce = window.setTimeout(() => {
      void this._loadDocuments();
    }, 300);
  };

  private _formatDate = (iso: string): string => {
    if (!iso) return "—";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  private _getTabCounts = (): Record<TabKey, number> => {
    return (
      this.state.tabCounts || {
        action_required: 0,
        waiting: 0,
        completed: 0,
        sent: 0,
        all: 0,
      }
    );
  };

  private _toggleParticipants = async (docId: string): Promise<void> => {
    const isExpanding = !this.state.expandedDocIds[docId];

    this.setState((prev) => ({
      expandedDocIds: {
        ...prev.expandedDocIds,
        [docId]: !prev.expandedDocIds[docId],
      },
    }));

    if (isExpanding && !this.state.detailsCache[docId]) {
      this.setState((prev) => ({
        detailsLoading: { ...prev.detailsLoading, [docId]: true },
      }));

      try {
        const detail = await SignDexApiService.getDocumentDetail(docId);

        const recipients: ISignDexDocumentRecipientMini[] = (
          detail.recipients || []
        ).map((r) => ({
          id: r.id,
          name: r.name || r.email || "(unnamed)",
          email: r.email,
          role: this._roleLabel(r.role),
          signingStatus: r.signingStatus,
          signedAt: r.signedAt,
          isCurrentUser: !!(
            r.email &&
            this.state.currentUserEmail &&
            r.email.toLowerCase() ===
              this.state.currentUserEmail.toLowerCase()
          ),
        }));

        this.setState((prev) => ({
          detailsCache: { ...prev.detailsCache, [docId]: recipients },
          detailsLoading: { ...prev.detailsLoading, [docId]: false },
        }));
      } catch (err) {
        console.warn(
          `[SignatureStatus] Could not load participants for ${docId}:`,
          err,
        );
        this.setState((prev) => ({
          detailsLoading: { ...prev.detailsLoading, [docId]: false },
        }));
      }
    }
  };

  private _closeAllParticipants = (): void => {
    if (Object.keys(this.state.expandedDocIds).length === 0) return;
    this.setState({ expandedDocIds: {} });
  };

  private _roleLabel = (role: string): string => {
    switch (role) {
      case "SIGNER":
        return "Signer";
      case "APPROVER":
        return "Approver";
      case "VIEWER":
        return "Viewer";
      default:
        return role;
    }
  };

  private _getParticipantInitial = (name: string): string => {
    const trimmed = (name || "").trim();
    return trimmed ? trimmed.charAt(0).toUpperCase() : "?";
  };

  private _getStatusClass = (status: string): string => {
    switch (status) {
      case "DRAFT":
        return styles.statusDraft;
      case "PENDING":
        return styles.statusPending;
      case "COMPLETED":
        return styles.statusCompleted;
      case "REJECTED":
        return styles.statusRejected;
      case "VOIDED":
        return styles.statusVoided;
      case "EXPIRED":
        return styles.statusExpired;
      case "EXPIRES SOON":
        return styles.statusExpiresSoon;
      case "WAITING ON OTHERS":
        return styles.statusWaiting;
      case "NEEDS TO APPROVE":
        return styles.statusNeedsApprove;
      case "NEEDS SIGNATURE":
        return styles.statusNeedsSignature;
      default:
        return styles.statusDefault;
    }
  };

  private _renderActions = (doc: IStatusRow): JSX.Element => {
    if (doc.status === "DRAFT") {
      return (
        <button
          className={styles.actionButtonPrimary}
          onClick={() => {
            this._onRowAction("edit", doc).catch(console.error);
          }}
          type="button"
        >
          Edit
        </button>
      );
    }

    if (doc.myAction === "sign") {
      return (
        <button
          className={styles.actionButtonSign}
          onClick={() => {
            this._onRowAction("sign", doc).catch(console.error);
          }}
          type="button"
        >
          Sign
        </button>
      );
    }
    if (doc.myAction === "approve") {
      return (
        <button
          className={styles.actionButtonApprove}
          onClick={() => {
            this._onRowAction("approve", doc).catch(console.error);
          }}
          type="button"
        >
          Approve
        </button>
      );
    }

    if (doc.status === "NEEDS SIGNATURE") {
      return (
        <button
          className={styles.actionButtonSign}
          onClick={() => {
            this._onRowAction("sign", doc).catch(console.error);
          }}
          type="button"
        >
          Sign
        </button>
      );
    }

    if (doc.status === "NEEDS TO APPROVE") {
      return (
        <button
          className={styles.actionButtonApprove}
          onClick={() => {
            this._onRowAction("approve", doc).catch(console.error);
          }}
          type="button"
        >
          Approve
        </button>
      );
    }

    if (doc.status === "COMPLETED") {
      return (
        <div className={styles.actionButtonGroup}>
          <IconButton
            iconProps={{ iconName: "View" }}
            title="View"
            ariaLabel="View"
            onClick={() => {
              this._onRowAction("view", doc).catch(console.error);
            }}
          />
          <IconButton
            iconProps={{ iconName: "Download" }}
            title="Download"
            ariaLabel="Download"
            onClick={() => {
              this._onRowAction("download", doc).catch(console.error);
            }}
          />
        </div>
      );
    }

    return (
      <button
        className={styles.actionButtonSecondary}
        onClick={() => {
          this._onRowAction("view", doc).catch(console.error);
        }}
        type="button"
      >
        View
      </button>
    );
  };

  private _onRowAction = async (
    action: string,
    doc: IStatusRow,
  ): Promise<void> => {
    const returnTo = encodeURIComponent(
      `/documents?tab=${this.state.activeTab}`,
    );
    const base = `https://dev.signdex.io/documents/${doc.id}`;

    if (action === "sign" || action === "approve") {
      window.open(`${base}?action=${action}&returnTo=${returnTo}`, "_blank");
      return;
    }

    if (action === "view" || action === "edit") {
      window.open(`${base}?returnTo=${returnTo}`, "_blank");
      return;
    }

    if (action === "download") {
      try {
        const url = await SignDexApiService.getDocumentDownloadUrl(doc.id);
        if (url) {
          window.open(url, "_blank");
        } else {
          console.warn("[SignatureStatus] No download URL found for", doc.id);
          window.open(base, "_blank");
        }
      } catch (err) {
        console.error("[SignatureStatus] Download failed:", err);
      }
      return;
    }
  };

  private _handleColumnHeaderClick = (
    key: "lastUpdated" | "createdBy",
  ): void => {
    this.setState((prev) => {
      const sameColumn = prev.sortKey === key;
      const nextSortKey = sameColumn ? prev.sortKey : key;
      const nextSortOrder: "asc" | "desc" = sameColumn
        ? prev.sortOrder === "asc"
          ? "desc"
          : "asc"
        : "asc";

      return {
        sortKey: nextSortKey,
        sortOrder: nextSortOrder,
        page: 1,
      };
    });
  };

  private _renderSortIcon = (
    key: "lastUpdated" | "createdBy",
  ): JSX.Element => {
    const isActive = this.state.sortKey === key;
    if (!isActive) {
      return <Icon iconName="MoreVertical" className={styles.sortIconIdle} />;
    }
    return (
      <Icon
        iconName={this.state.sortOrder === "asc" ? "SortUp" : "SortDown"}
        className={styles.sortIconActive}
      />
    );
  };

  public render(): JSX.Element {
    const tabCounts = this._getTabCounts();
    const tabs: ITabDef[] = [
      {
        key: "action_required",
        label: "Action Required",
        count: tabCounts.action_required,
      },
      { key: "waiting", label: "Waiting on Others", count: tabCounts.waiting },
      { key: "completed", label: "Completed", count: tabCounts.completed },
      { key: "sent", label: "Sent", count: tabCounts.sent },
      { key: "all", label: "All Documents", count: tabCounts.all },
    ];

    const documents = this.state.documents;

    return (
      <div className={styles.container}>
        {/* Header */}
        <div className={styles.header}>
          <div className={styles.headerLeft}>
            <div className={styles.headerTitle}>Signature Status</div>
            <div className={styles.headerSubtitle}>
              View and track your SignDex documents
            </div>
          </div>
          {/* <button
            className={styles.closeButton}
            onClick={this.props.close}
            aria-label="Close"
            title="Close"
            type="button"
          >
            <Icon iconName="Cancel" />
          </button> */}
        </div>

        {/* Body */}
        <div className={styles.body}>
          {/* Tabs + Filter row */}
          <div className={styles.toolbarRow}>
            <div className={styles.tabs}>
              {tabs.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  className={
                    this.state.activeTab === t.key
                      ? styles.tabActive
                      : styles.tab
                  }
                  onClick={() => {
                    this.setState(
                      {
                        activeTab: t.key,
                        statusFilter: "",
                        page: 1,
                        documents: [],
                        loading: true,
                        error: "",
                      },
                      () => {
                        void this._loadDocuments();
                      },
                    );
                  }}
                >
                  <span className={styles.tabLabel}>{t.label}</span>
                  <span
                    className={
                      this.state.activeTab === t.key
                        ? styles.tabCountActive
                        : styles.tabCount
                    }
                  >
                    {t.count}
                  </span>
                </button>
              ))}
            </div>

            <div className={styles.toolbarRight}>
              {this.state.activeTab === "all" && (
                <StatusFilterDropdown
                  value={this.state.statusFilter}
                  onChange={(key) => {
                    this.setState(
                      {
                        statusFilter: key,
                        page: 1,
                        documents: [],
                        loading: true,
                        error: "",
                      },
                      () => {
                        void this._loadDocuments();
                      },
                    );
                  }}
                />
              )}

              <div className={styles.searchBox}>
                <Icon iconName="Search" className={styles.searchIcon} />
                <input
                  type="text"
                  className={styles.searchInput}
                  placeholder="Search by title, participant, ..."
                  value={this.state.searchText}
                  onChange={(e) => this._onSearchChange(e.target.value)}
                />
                {this.state.searchText && (
                  <button
                    type="button"
                    className={styles.searchClear}
                    onClick={() =>
                      this.setState({ searchText: "", page: 1 }, () => {
                        void this._loadDocuments();
                      })
                    }
                    title="Clear"
                  >
                    <Icon iconName="Cancel" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Table */}
          <div className={styles.tableWrap}>
            {this.state.loading && this.state.documents.length === 0 && (
              <div className={styles.loadingState}>
                <Spinner
                  size={SpinnerSize.large}
                  label="Loading documents…"
                />
              </div>
            )}

            {this.state.error && (
              <div className={styles.errorState}>
                <Icon iconName="ErrorBadge" className={styles.errorIcon} />
                <div className={styles.errorMessage}>{this.state.error}</div>
                <button
                  type="button"
                  className={styles.retryButton}
                  onClick={() => {
                    void this._loadDocuments();
                  }}
                >
                  Retry
                </button>
              </div>
            )}

            {!this.state.error &&
              !(this.state.loading && this.state.documents.length === 0) && (
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th className={styles.thTitle}>DOCUMENT TITLE</th>
                      <th className={styles.thParticipants}>PARTICIPANTS</th>
                      <th className={styles.thStatus}>STATUS</th>

                      <th
                        className={`${styles.thUpdated} ${styles.thSortable} ${
                          this.state.sortKey === "lastUpdated"
                            ? styles.thSortableActive
                            : ""
                        }`}
                        onClick={() =>
                          this._handleColumnHeaderClick("lastUpdated")
                        }
                      >
                        <div className={styles.thSortInner}>
                          <span>LAST UPDATED</span>
                          {this._renderSortIcon("lastUpdated")}
                        </div>
                      </th>

                      <th
                        className={`${styles.thCreatedBy} ${styles.thSortable} ${
                          this.state.sortKey === "createdBy"
                            ? styles.thSortableActive
                            : ""
                        }`}
                        onClick={() =>
                          this._handleColumnHeaderClick("createdBy")
                        }
                      >
                        <div className={styles.thSortInner}>
                          <span>CREATED BY</span>
                          {this._renderSortIcon("createdBy")}
                        </div>
                      </th>

                      <th className={styles.thAction}>ACTION</th>
                    </tr>
                  </thead>
                  <tbody>
                    {documents.length === 0 ? (
                      <tr>
                        <td colSpan={6} className={styles.emptyCell}>
                          <div className={styles.emptyState}>
                            <div className={styles.emptyTitle}>
                              No documents found
                            </div>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      documents.map((doc) => (
                        <tr key={doc.id} className={styles.row}>
                          <td className={styles.tdTitle}>
                            <Icon iconName="PDF" className={styles.docIcon} />
                            <span
                              className={styles.docTitleText}
                              title={doc.title}
                            >
                              {doc.title}
                            </span>
                          </td>

                          <td className={styles.tdParticipants}>
                            {(() => {
                              const participants =
                                this.state.detailsCache[doc.id];
                              const count =
                                (participants && participants.length) ||
                                doc.participantCount ||
                                0;
                              const isSequential =
                                (doc.signingOrder || "").toUpperCase() ===
                                "SEQUENTIAL";

                              const iAmParticipant = !!(
                                participants &&
                                participants.some((p) => p.isCurrentUser)
                              );
                              const showNext =
                                count <= 1 ||
                                isSequential ||
                                (this.state.activeTab === "waiting" &&
                                  !iAmParticipant);

                              if (showNext) {
                                let name = doc.nextAssigneeName;
                                let role = doc.nextAssigneeRole
                                  ? this._roleLabel(doc.nextAssigneeRole)
                                  : "";

                                if (
                                  !name &&
                                  participants &&
                                  participants.length > 0
                                ) {
                                  const open = participants.filter(
                                    (p) =>
                                      p.signingStatus !== "SIGNED" &&
                                      p.signingStatus !== "APPROVED",
                                  );
                                  const p = open[0] || participants[0];
                                  name = p.name;
                                  role = p.role;
                                }

                                if (name) {
                                  return (
                                    <div className={styles.participant}>
                                      <div
                                        className={styles.participantName}
                                        title={name}
                                      >
                                        {name}
                                      </div>
                                      <div className={styles.participantRole}>
                                        {role}
                                      </div>
                                    </div>
                                  );
                                }
                                return (
                                  <span className={styles.participantRole}>
                                    …
                                  </span>
                                );
                              }

                              return (
                                <>
                                  <button
                                    type="button"
                                    className={styles.participantsSummary}
                                    onClick={() =>
                                      void this._toggleParticipants(doc.id)
                                    }
                                    aria-expanded={
                                      !!this.state.expandedDocIds[doc.id]
                                    }
                                  >
                                    <span
                                      className={
                                        styles.participantsSummaryCount
                                      }
                                    >
                                      {count} Participants
                                    </span>
                                    <Icon
                                      iconName={
                                        this.state.expandedDocIds[doc.id]
                                          ? "ChevronUp"
                                          : "ChevronDown"
                                      }
                                      className={
                                        styles.participantsSummaryChevron
                                      }
                                    />
                                  </button>

                                  <div
                                    className={styles.participantsSummarySub}
                                  >
                                    {this._orderLabel(doc.signingOrder)}
                                  </div>

                                  {this.state.expandedDocIds[doc.id] && (
                                    <div
                                      className={styles.participantsPanel}
                                    >
                                      <div
                                        className={
                                          styles.participantsPanelHeader
                                        }
                                      >
                                        PARTICIPANTS
                                      </div>

                                      {!participants ? (
                                        <div
                                          className={styles.participantsLoading}
                                        >
                                          <Spinner
                                            size={SpinnerSize.small}
                                          />
                                        </div>
                                      ) : (
                                        participants.map((p, i) => (
                                          <div
                                            key={p.id || i}
                                            className={
                                              styles.participantItem
                                            }
                                          >
                                            <div
                                              className={
                                                styles.participantAvatar
                                              }
                                            >
                                              {this._getParticipantInitial(
                                                p.name,
                                              )}
                                            </div>
                                            <div
                                              className={
                                                styles.participantItemMeta
                                              }
                                            >
                                              <div
                                                className={
                                                  styles.participantItemName
                                                }
                                              >
                                                {p.name}
                                                {p.isCurrentUser && (
                                                  <span
                                                    className={
                                                      styles.youBadge
                                                    }
                                                  >
                                                    YOU
                                                  </span>
                                                )}
                                              </div>
                                              <div
                                                className={
                                                  styles.participantItemRole
                                                }
                                              >
                                                {p.role}
                                              </div>
                                            </div>
                                            {p.signingStatus === "SIGNED" ? (
                                              <div
                                                className={
                                                  styles.participantSignedBadge
                                                }
                                              >
                                                <Icon iconName="CheckMark" />
                                              </div>
                                            ) : (
                                              p.role !== "Viewer" && (
                                                <div
                                                  className={
                                                    styles.participantPendingBadge
                                                  }
                                                >
                                                  <Icon iconName="Clock" />
                                                </div>
                                              )
                                            )}
                                          </div>
                                        ))
                                      )}
                                    </div>
                                  )}
                                </>
                              );
                            })()}
                          </td>

                          <td className={styles.tdStatus}>
                            <span
                              className={`${styles.statusPill} ${this._getStatusClass(
                                doc.status,
                              )}`}
                            >
                              {doc.status}
                            </span>
                          </td>
                          <td className={styles.tdUpdated}>
                            {doc.lastUpdated}
                          </td>
                          <td
                            className={styles.tdCreatedBy}
                            title={doc.createdByLabel}
                          >
                            {doc.createdByLabel}
                          </td>
                          <td className={styles.tdAction}>
                            {this._renderActions(doc)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}
          </div>

          {/* Pagination Footer */}
          <div className={styles.paginationRow}>
            <div className={styles.paginationLeft}>
              Showing{" "}
              <strong>
                {this.state.total === 0
                  ? "0"
                  : (this.state.page - 1) * this.state.perPage + 1}
                –
                {Math.min(
                  this.state.page * this.state.perPage,
                  this.state.total,
                )}
              </strong>{" "}
              out of <strong>{this.state.total}</strong> Results
            </div>

            <div className={styles.paginationRight}>
              <div className={styles.rowsPerPage}>
                Rows per page
                <select
                  className={styles.rowsPerPageSelect}
                  value={this.state.perPage}
                  onChange={(e) => {
                    const perPage = Number(e.target.value);
                    this.setState(
                      { perPage, page: 1 },
                      () => {
                        void this._loadDocuments();
                      },
                    );
                  }}
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                </select>
              </div>

              <div className={styles.pageNav}>
                <span>
                  Page <strong>{this.state.page}</strong> of{" "}
                  <strong>{Math.max(1, this.state.totalPages)}</strong>
                </span>
                <button
                  className={styles.navBtn}
                  disabled={this.state.page === 1}
                  onClick={() => {
                    this.setState({ page: 1 }, () => {
                      void this._loadDocuments();
                    });
                  }}
                  title="First page"
                >
                  «
                </button>
                <button
                  className={styles.navBtn}
                  disabled={this.state.page === 1}
                  onClick={() => {
                    this.setState(
                      (p) => ({ page: p.page - 1 }),
                      () => {
                        void this._loadDocuments();
                      },
                    );
                  }}
                  title="Previous page"
                >
                  ‹
                </button>
                <button
                  className={styles.navBtn}
                  disabled={
                    this.state.page === this.state.totalPages ||
                    this.state.totalPages === 0
                  }
                  onClick={() => {
                    this.setState(
                      (p) => ({ page: p.page + 1 }),
                      () => {
                        void this._loadDocuments();
                      },
                    );
                  }}
                  title="Next page"
                >
                  ›
                </button>
                <button
                  className={styles.navBtn}
                  disabled={
                    this.state.page === this.state.totalPages ||
                    this.state.totalPages === 0
                  }
                  onClick={() => {
                    this.setState(
                      { page: this.state.totalPages },
                      () => {
                        void this._loadDocuments();
                      },
                    );
                  }}
                  title="Last page"
                >
                  »
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }
}

// ═══════════════════════════════════════════════
// 2. BASE DIALOG WRAPPER
// ═══════════════════════════════════════════════

export default class SignatureStatusDialog extends BaseDialog {
  public onLoginRequired?: () => void;

  public render(el: HTMLElement): void {
    const root = createRoot(el);
    root.render(
      <SignatureStatusDialogContent
        close={() => this.close()}
        onLoginRequired={this.onLoginRequired}
      />
    );
  }

  public getConfig(): IDialogConfiguration {
    return { width: 90, height: 95 }; // 90% width, 95% height
  }

  protected onAfterClose(): void {
    // React unmount is handled by ReactDOM when the Office dialog window unloads.
    // Nothing to do here.
  }
}
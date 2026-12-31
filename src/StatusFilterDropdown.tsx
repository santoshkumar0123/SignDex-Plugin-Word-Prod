import * as React from 'react';

// 👇 Safely import the module and fallback to an empty object if it fails
const styles: any = require('./StatusFilterDropdown.module.scss');

// Same keys the dialog already uses: "filter:action_required", "status:PENDING", ... ("" = nothing selected)
export type StatusFilterValue = string;

interface IOption {
  key: StatusFilterValue;
  label: string;
  icon: React.ReactNode;
  color: string;
}

/* ---------- small inline icons (no extra libraries needed) ---------- */
const Svg: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);

const PencilIcon = () => (
  <Svg>
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
  </Svg>
);
const ApprovalIcon = () => (
  <Svg>
    <path d="M21.8 10A10 10 0 1 1 17 3.3" />
    <path d="m9 11 3 3L22 4" />
  </Svg>
);
const FileIcon = () => (
  <Svg>
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
    <path d="M14 2v6h6" />
  </Svg>
);
const DotIcon = () => (
  <Svg>
    <circle cx="12" cy="12" r="4" fill="currentColor" stroke="none" />
  </Svg>
);
const CheckCircleIcon = () => (
  <Svg>
    <circle cx="12" cy="12" r="9" />
    <path d="m8.5 12 2.5 2.5 4.5-5" />
  </Svg>
);
const XCircleIcon = () => (
  <Svg>
    <circle cx="12" cy="12" r="9" />
    <path d="m9 9 6 6M15 9l-6 6" />
  </Svg>
);
const BanIcon = () => (
  <Svg>
    <circle cx="12" cy="12" r="9" />
    <path d="m5.6 5.6 12.8 12.8" />
  </Svg>
);
const ClockIcon = () => (
  <Svg>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </Svg>
);
const ChevronIcon = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="m6 9 6 6 6-6" />
  </svg>
);
const CloseIcon = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M18 6 6 18M6 6l12 12" />
  </svg>
);

/* ---------- options ---------- */
const MY_ACTIONS: IOption[] = [
  {
    key: 'filter:action_required',
    label: 'Needs My Signature',
    icon: <PencilIcon />,
    color: '#6366f1',
  },
  {
    key: 'filter:waiting',
    label: 'Needs My Approval',
    icon: <ApprovalIcon />,
    color: '#8b5cf6',
  },
];

const DOCUMENT_STATUS: IOption[] = [
  { key: 'status:DRAFT', label: 'Draft', icon: <FileIcon />, color: '#6b7280' },
  { key: 'status:PENDING', label: 'Pending', icon: <DotIcon />, color: '#93c5fd' },
  {
    key: 'status:COMPLETED',
    label: 'Completed',
    icon: <CheckCircleIcon />,
    color: '#22c55e',
  },
  {
    key: 'status:REJECTED',
    label: 'Rejected',
    icon: <XCircleIcon />,
    color: '#ef4444',
  },
  { key: 'status:VOIDED', label: 'Voided', icon: <BanIcon />, color: '#6b7280' },
  {
    key: 'status:EXPIRED',
    label: 'Expired',
    icon: <ClockIcon />,
    color: '#f59e0b',
  },
];

const ALL_OPTIONS = [...MY_ACTIONS, ...DOCUMENT_STATUS];

/* ---------- component ---------- */
export interface IStatusFilterDropdownProps {
  value: StatusFilterValue; // "" = nothing selected
  onChange: (value: StatusFilterValue) => void; // "" when the X is clicked
  placeholder?: string;
}

export const StatusFilterDropdown: React.FC<IStatusFilterDropdownProps> = ({
  value,
  onChange,
  placeholder = 'Filter by Status',
}) => {
  const [open, setOpen] = React.useState(false);
  const rootRef = React.useRef<HTMLDivElement>(null);

  // close on outside click / Escape
  React.useEffect((): void | (() => void) => {
    if (!open) return;

    const onDocClick = (e: MouseEvent): void => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const selected = ALL_OPTIONS.filter((o) => o.key === value)[0];

  const handleSelect = (key: StatusFilterValue): void => {
    onChange(key);
    setOpen(false);
  };

  const handleClear = (e: React.MouseEvent): void => {
    e.stopPropagation();
    onChange('');
    setOpen(false);
  };

  const renderOption = (o: IOption): JSX.Element => (
    <li
      key={o.key}
      role="option"
      aria-selected={o.key === value}
      className={`${styles.option || ''} ${
        o.key === value ? styles.optionSelected || '' : ''
      }`}
      onClick={() => handleSelect(o.key)}
    >
      <span className={styles.optionIcon || ''} style={{ color: o.color }}>
        {o.icon}
      </span>
      <span>{o.label}</span>
    </li>
  );

  // 👇 Fallback safely to standard string if styles fail to load
  const safeStyles = {
    root: styles.root || 'status-dropdown',
    trigger: styles.trigger || 'status-trigger',
    triggerOpen: styles.triggerOpen || 'status-trigger-open',
    triggerSelected: styles.triggerSelected || 'status-trigger-selected',
    triggerText: styles.triggerText || 'status-trigger-text',
    chevron: styles.chevron || 'status-chevron',
    clear: styles.clear || 'status-clear',
    menu: styles.menu || 'status-menu',
    groupLabel: styles.groupLabel || 'status-group-label',
    divider: styles.divider || 'status-divider',
  };

  return (
    <div className={safeStyles.root} ref={rootRef}>
      {/* Trigger */}
      <button
        type="button"
        className={`${safeStyles.trigger} ${open ? safeStyles.triggerOpen : ''} ${
          selected ? safeStyles.triggerSelected : ''
        }`}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span className={safeStyles.triggerText}>
          {selected ? selected.label : placeholder}
        </span>
        {!selected && (
          <span className={safeStyles.chevron}>
            <ChevronIcon />
          </span>
        )}
      </button>

      {/* X button (only when something is selected) */}
      {selected && (
        <button
          type="button"
          className={safeStyles.clear}
          aria-label="Clear status filter"
          onClick={handleClear}
        >
          <CloseIcon />
        </button>
      )}

      {/* Menu */}
      {open && (
        <ul className={safeStyles.menu} role="listbox">
          <li className={safeStyles.groupLabel} role="presentation">
            My Actions
          </li>
          {MY_ACTIONS.map(renderOption)}

          <li className={safeStyles.divider} role="separator" />

          <li className={safeStyles.groupLabel} role="presentation">
            Document Status
          </li>
          {DOCUMENT_STATUS.map(renderOption)}
        </ul>
      )}
    </div>
  );
};

export default StatusFilterDropdown;























// import * as React from 'react';
// import * as stylesImport from './StatusFilterDropdown.module.scss';
// const styles = (stylesImport as any).default || stylesImport;

// // Same keys the dialog already uses: "filter:action_required", "status:PENDING", ... ("" = nothing selected)
// export type StatusFilterValue = string;

// interface IOption {
//   key: StatusFilterValue;
//   label: string;
//   icon: React.ReactNode;
//   color: string;
// }

// /* ---------- small inline icons (no extra libraries needed) ---------- */
// const Svg: React.FC<{ children: React.ReactNode }> = ({ children }) => (
//   <svg
//     width="18"
//     height="18"
//     viewBox="0 0 24 24"
//     fill="none"
//     stroke="currentColor"
//     strokeWidth="1.8"
//     strokeLinecap="round"
//     strokeLinejoin="round"
//     aria-hidden="true"
//   >
//     {children}
//   </svg>
// );

// const PencilIcon = () => (
//   <Svg>
//     <path d="M12 20h9" />
//     <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
//   </Svg>
// );
// const ApprovalIcon = () => (
//   <Svg>
//     <path d="M21.8 10A10 10 0 1 1 17 3.3" />
//     <path d="m9 11 3 3L22 4" />
//   </Svg>
// );
// const FileIcon = () => (
//   <Svg>
//     <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
//     <path d="M14 2v6h6" />
//   </Svg>
// );
// const DotIcon = () => (
//   <Svg>
//     <circle cx="12" cy="12" r="4" fill="currentColor" stroke="none" />
//   </Svg>
// );
// const CheckCircleIcon = () => (
//   <Svg>
//     <circle cx="12" cy="12" r="9" />
//     <path d="m8.5 12 2.5 2.5 4.5-5" />
//   </Svg>
// );
// const XCircleIcon = () => (
//   <Svg>
//     <circle cx="12" cy="12" r="9" />
//     <path d="m9 9 6 6M15 9l-6 6" />
//   </Svg>
// );
// const BanIcon = () => (
//   <Svg>
//     <circle cx="12" cy="12" r="9" />
//     <path d="m5.6 5.6 12.8 12.8" />
//   </Svg>
// );
// const ClockIcon = () => (
//   <Svg>
//     <circle cx="12" cy="12" r="9" />
//     <path d="M12 7v5l3 2" />
//   </Svg>
// );
// const ChevronIcon = () => (
//   <svg
//     width="16"
//     height="16"
//     viewBox="0 0 24 24"
//     fill="none"
//     stroke="currentColor"
//     strokeWidth="2"
//     strokeLinecap="round"
//     strokeLinejoin="round"
//     aria-hidden="true"
//   >
//     <path d="m6 9 6 6 6-6" />
//   </svg>
// );
// const CloseIcon = () => (
//   <svg
//     width="16"
//     height="16"
//     viewBox="0 0 24 24"
//     fill="none"
//     stroke="currentColor"
//     strokeWidth="2"
//     strokeLinecap="round"
//     strokeLinejoin="round"
//     aria-hidden="true"
//   >
//     <path d="M18 6 6 18M6 6l12 12" />
//   </svg>
// );

// /* ---------- options ---------- */
// const MY_ACTIONS: IOption[] = [
//   {
//     key: 'filter:action_required',
//     label: 'Needs My Signature',
//     icon: <PencilIcon />,
//     color: '#6366f1',
//   },
//   {
//     key: 'filter:waiting',
//     label: 'Needs My Approval',
//     icon: <ApprovalIcon />,
//     color: '#8b5cf6',
//   },
// ];

// const DOCUMENT_STATUS: IOption[] = [
//   { key: 'status:DRAFT', label: 'Draft', icon: <FileIcon />, color: '#6b7280' },
//   { key: 'status:PENDING', label: 'Pending', icon: <DotIcon />, color: '#93c5fd' },
//   {
//     key: 'status:COMPLETED',
//     label: 'Completed',
//     icon: <CheckCircleIcon />,
//     color: '#22c55e',
//   },
//   {
//     key: 'status:REJECTED',
//     label: 'Rejected',
//     icon: <XCircleIcon />,
//     color: '#ef4444',
//   },
//   { key: 'status:VOIDED', label: 'Voided', icon: <BanIcon />, color: '#6b7280' },
//   {
//     key: 'status:EXPIRED',
//     label: 'Expired',
//     icon: <ClockIcon />,
//     color: '#f59e0b',
//   },
// ];

// const ALL_OPTIONS = [...MY_ACTIONS, ...DOCUMENT_STATUS];

// /* ---------- component ---------- */
// export interface IStatusFilterDropdownProps {
//   value: StatusFilterValue; // "" = nothing selected
//   onChange: (value: StatusFilterValue) => void; // "" when the X is clicked
//   placeholder?: string;
// }

// export const StatusFilterDropdown: React.FC<IStatusFilterDropdownProps> = ({
//   value,
//   onChange,
//   placeholder = 'Filter by Status',
// }) => {
//   const [open, setOpen] = React.useState(false);
//   const rootRef = React.useRef<HTMLDivElement>(null);

//   // close on outside click / Escape
//   React.useEffect((): void | (() => void) => {
//     if (!open) return;

//     const onDocClick = (e: MouseEvent): void => {
//       if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
//         setOpen(false);
//       }
//     };
//     const onKey = (e: KeyboardEvent): void => {
//       if (e.key === 'Escape') setOpen(false);
//     };

//     document.addEventListener('mousedown', onDocClick);
//     document.addEventListener('keydown', onKey);
//     return () => {
//       document.removeEventListener('mousedown', onDocClick);
//       document.removeEventListener('keydown', onKey);
//     };
//   }, [open]);

//   const selected = ALL_OPTIONS.filter((o) => o.key === value)[0];

//   const handleSelect = (key: StatusFilterValue): void => {
//     onChange(key);
//     setOpen(false);
//   };

//   const handleClear = (e: React.MouseEvent): void => {
//     e.stopPropagation();
//     onChange('');
//     setOpen(false);
//   };

//   const renderOption = (o: IOption): JSX.Element => (
//     <li
//       key={o.key}
//       role="option"
//       aria-selected={o.key === value}
//       className={`${styles.option} ${
//         o.key === value ? styles.optionSelected : ''
//       }`}
//       onClick={() => handleSelect(o.key)}
//     >
//       <span className={styles.optionIcon} style={{ color: o.color }}>
//         {o.icon}
//       </span>
//       <span>{o.label}</span>
//     </li>
//   );

//   return (
//     <div className={styles.root} ref={rootRef}>
//       {/* Trigger */}
//       <button
//         type="button"
//         className={`${styles.trigger} ${open ? styles.triggerOpen : ''} ${
//           selected ? styles.triggerSelected : ''
//         }`}
//         aria-haspopup="listbox"
//         aria-expanded={open}
//         onClick={() => setOpen((o) => !o)}
//       >
//         <span className={styles.triggerText}>
//           {selected ? selected.label : placeholder}
//         </span>
//         {!selected && (
//           <span className={styles.chevron}>
//             <ChevronIcon />
//           </span>
//         )}
//       </button>

//       {/* X button (only when something is selected) */}
//       {selected && (
//         <button
//           type="button"
//           className={styles.clear}
//           aria-label="Clear status filter"
//           onClick={handleClear}
//         >
//           <CloseIcon />
//         </button>
//       )}

//       {/* Menu */}
//       {open && (
//         <ul className={styles.menu} role="listbox">
//           <li className={styles.groupLabel} role="presentation">
//             My Actions
//           </li>
//           {MY_ACTIONS.map(renderOption)}

//           <li className={styles.divider} role="separator" />

//           <li className={styles.groupLabel} role="presentation">
//             Document Status
//           </li>
//           {DOCUMENT_STATUS.map(renderOption)}
//         </ul>
//       )}
//     </div>
//   );
// };

// export default StatusFilterDropdown;
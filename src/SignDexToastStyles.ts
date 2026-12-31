// SignDex toast styles — injected at runtime because SPFx Heft
// drops the .scss import from bundled files.

export const SIGNDEX_TOAST_CSS: string = `
#signdex-toast-root {
  position: fixed !important;
  top: 20px !important;
  right: 20px !important;
  z-index: 2147483647 !important;
  width: fit-content !important;
  max-width: 420px !important;
  pointer-events: none !important;
  font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Tahoma, Arial, sans-serif !important;
}

.signdex-toast {
  position: relative !important;
  display: flex !important;
  align-items: flex-start !important;

  /* ── Content-sized width (not fixed) ── */
  width: fit-content !important;
  min-width: 260px !important;
  max-width: 420px !important;

  min-height: 60px !important;
  box-sizing: border-box !important;

  /* ── Padding: less right padding since we removed left border ── */
  padding: 12px 36px 12px 12px !important;

  background: #ffffff !important;
  border: 1px solid #edebe9 !important;
  border-radius: 4px !important;
  box-shadow: 0 1px 10px 0 rgba(0,0,0,0.10), 0 2px 15px 0 rgba(0,0,0,0.05) !important;

  font-size: 13px !important;
  line-height: 1.4 !important;
  color: #323130 !important;
  pointer-events: auto !important;
  overflow: hidden !important;
  animation: signdex-toast-slide-in 0.3s ease-out !important;
}

/* ─── No left border — all four severities use plain white card ─── */

.signdex-toast__icon {
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
  flex: 0 0 20px !important;
  width: 20px !important;
  height: 20px !important;
  margin-right: 10px !important;
  margin-top: 1px !important;
  border-radius: 50% !important;
  color: #ffffff !important;
  font-size: 13px !important;
  font-weight: 700 !important;
  line-height: 1 !important;
}

/* ─── Alfresco green for success ─── */
.signdex-toast--success .signdex-toast__icon { background: #07bc0c !important; }
.signdex-toast--error   .signdex-toast__icon { background: #d13438 !important; }
.signdex-toast--warning .signdex-toast__icon { background: #ffb900 !important; }
.signdex-toast--info    .signdex-toast__icon { background: #0078d4 !important; }

.signdex-toast__message {
  flex: 1 1 auto !important;
  padding-top: 1px !important;
  padding-right: 8px !important;
  color: #323130 !important;
  font-size: 13px !important;
  line-height: 1.4 !important;
  word-break: break-word !important;
  white-space: pre-line !important;   /* ✅ preserves \n as line breaks */
}

.signdex-toast__close {
  position: absolute !important;
  top: 6px !important;
  right: 6px !important;
  width: 22px !important;
  height: 22px !important;
  padding: 0 !important;
  border: 0 !important;
  background: transparent !important;
  color: #605e5c !important;
  font-size: 14px !important;
  line-height: 22px !important;
  text-align: center !important;
  cursor: pointer !important;
  border-radius: 4px !important;
  opacity: 0.6 !important;
  transition: opacity 0.15s ease, background 0.15s ease !important;
}

.signdex-toast__close:hover {
  opacity: 1 !important;
  background: #f3f2f1 !important;
}

/* ─── Progress bar — NO transform rules (JS controls it) ─── */
.signdex-toast__progress {
  position: absolute !important;
  left: 0 !important;
  bottom: 0 !important;
  height: 3px !important;
  width: 100% !important;
  opacity: 0.85 !important;
  /* transform-origin and transform are set by JavaScript at runtime */
  transform-origin: left !important;
}

/* ─── Alfresco green for success ─── */
.signdex-toast--success .signdex-toast__progress { background: #07bc0c !important; }
.signdex-toast--error   .signdex-toast__progress { background: #d13438 !important; }
.signdex-toast--warning .signdex-toast__progress { background: #ffb900 !important; }
.signdex-toast--info    .signdex-toast__progress { background: #0078d4 !important; }

@keyframes signdex-toast-slide-in {
  from { opacity: 0; transform: translateX(100%); }
  to   { opacity: 1; transform: translateX(0); }
}

@keyframes signdex-toast-slide-out {
  from { opacity: 1; transform: translateX(0); }
  to   { opacity: 0; transform: translateX(100%); }
}
`;
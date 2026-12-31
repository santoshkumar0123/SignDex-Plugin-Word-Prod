import { SIGNDEX_TOAST_CSS } from './SignDexToastStyles';

export type SignDexToastType = "success" | "error" | "warning" | "info";
// SignDexToast.ts
export type SignDexToastSection = {
  heading: string;
  items: string[];
  color: string;   // e.g. "#d13438", "#ff8c00", "#0078d4"
};

const STYLE_ID = "signdex-toast-style";
let toastTimer: number | undefined;

function ensureStyles(targetDocument: Document): void {
  if (targetDocument.getElementById(STYLE_ID)) return;

  const style = targetDocument.createElement("style");
  style.id = STYLE_ID;
  style.type = "text/css";
  style.appendChild(document.createTextNode(SIGNDEX_TOAST_CSS));
  targetDocument.head.appendChild(style);
}

export function showSignDexToast(
  message: string | { intro: string; outro?: string; sections: SignDexToastSection[] },
  type: SignDexToastType = "info",
  duration: number = 5000
): void {
  console.log("[SignDex Toast] CALLED:", type, message);

  let targetDocument: Document = document;
  try {
    if (window.top && window.top.document) {
      targetDocument = window.top.document;
    }
  } catch {
    targetDocument = document;
  }

  ensureStyles(targetDocument);

  const existingToast = targetDocument.getElementById("signdex-toast-root");
  if (existingToast) {
    existingToast.remove();
  }

  if (toastTimer !== undefined) {
    window.clearTimeout(toastTimer);
    toastTimer = undefined;
  }

  // ─── Icon per type ───
  let typeIcon = "i";
  if (type === "success") typeIcon = "✓";
  else if (type === "error") typeIcon = "×";
  else if (type === "warning") typeIcon = "!";

  // ─── Root ───
  const root = targetDocument.createElement("div");
  root.id = "signdex-toast-root";

  // ─── Toast ───
  const toast = targetDocument.createElement("div");
  toast.className = `signdex-toast signdex-toast--${type}`;

  // ─── Icon ───
  const icon = targetDocument.createElement("div");
  icon.className = "signdex-toast__icon";
  icon.textContent = typeIcon;

   // ─── Message ───
  const messageElement = targetDocument.createElement("div");
  messageElement.className = "signdex-toast__message";
  messageElement.style.setProperty("white-space", "pre-line", "important");

  if (typeof message === "string") {
    messageElement.textContent = message;
  } else {
    // Build structured HTML
    const intro = targetDocument.createElement("div");
    intro.textContent = message.intro;
    intro.style.marginBottom = "8px";
    messageElement.appendChild(intro);

    message.sections.forEach((section) => {
      const wrap = targetDocument.createElement("div");
      wrap.style.borderLeft = `3px solid ${section.color}`;
      wrap.style.paddingLeft = "10px";
      wrap.style.margin = "8px 0";

      const heading = targetDocument.createElement("div");
      heading.textContent = section.heading;
      heading.style.fontWeight = "600";
      heading.style.color = section.color;
      heading.style.marginBottom = "4px";
      wrap.appendChild(heading);

      section.items.forEach((item) => {
        const line = targetDocument.createElement("div");
        line.textContent = `• ${item}`;
        line.style.color = "#323130";
        line.style.marginLeft = "4px";
        wrap.appendChild(line);
      });

      messageElement.appendChild(wrap);
    });

    if (message.outro) {
      const outro = targetDocument.createElement("div");
      outro.textContent = message.outro;
      outro.style.marginTop = "8px";
      messageElement.appendChild(outro);
    }
  }

  // ─── Close button ───
  const closeButton = targetDocument.createElement("button");
  closeButton.type = "button";
  closeButton.className = "signdex-toast__close";
  closeButton.textContent = "×";
  closeButton.setAttribute("aria-label", "Close notification");

  // ─── Progress bar ───
  const progress = targetDocument.createElement("div");
  progress.className = "signdex-toast__progress";
  progress.style.transform = "scaleX(1)";

  // ─── Assemble ───
  toast.appendChild(icon);
  toast.appendChild(messageElement);
  toast.appendChild(closeButton);
  toast.appendChild(progress);
  root.appendChild(toast);
  targetDocument.body.appendChild(root);

  // ═══════════════════════════════════════════════════════════
  // PROGRESS + AUTO-DISMISS (with pause-on-hover)
  // ═══════════════════════════════════════════════════════════
  const startTime = Date.now();
  let pausedAt = 0;
  let totalPausedMs = 0;
  let isPaused = false;
  let rafId = 0;

  const removeToast = (): void => {
    if (rafId) window.cancelAnimationFrame(rafId);
    if (root.parentNode) root.remove();
    if (toastTimer !== undefined) {
      window.clearTimeout(toastTimer);
      toastTimer = undefined;
    }
  };

  const tick = (): void => {
    if (!isPaused) {
      const now = Date.now();
      const totalElapsed = now - startTime - totalPausedMs;
      const ratio = Math.min(1, totalElapsed / duration);

      progress.style.transform = `scaleX(${1 - ratio})`;

      if (ratio >= 1) {
        removeToast();
        return;
      }
    }
    rafId = window.requestAnimationFrame(tick);
  };

  rafId = window.requestAnimationFrame(tick);

  // ─── Pause on hover ───
  toast.addEventListener("mouseenter", () => {
    if (!isPaused) {
      isPaused = true;
      pausedAt = Date.now();
    }
  });

  toast.addEventListener("mouseleave", () => {
    if (isPaused) {
      totalPausedMs += Date.now() - pausedAt;
      isPaused = false;
    }
  });

  // ─── Close button ───
  closeButton.addEventListener("click", removeToast);

  // ─── Safety net (in case RAF fails somehow) ───
  toastTimer = window.setTimeout(removeToast, duration * 3);
}





















// import { SIGNDEX_TOAST_CSS } from './SignDexToastStyles';

// export type SignDexToastType = "success" | "error" | "warning" | "info";

// const STYLE_ID = "signdex-toast-style";
// let toastTimer: number | undefined;

// function ensureStyles(targetDocument: Document): void {
//   if (targetDocument.getElementById(STYLE_ID)) return;

//   const style = targetDocument.createElement("style");
//   style.id = STYLE_ID;
//   style.type = "text/css";
//   style.appendChild(document.createTextNode(SIGNDEX_TOAST_CSS));
//   targetDocument.head.appendChild(style);
// }

// export function showSignDexToast(
//   message: string,
//   type: SignDexToastType = "info",
//   duration: number = 5000
// ): void {
//   console.log("[SignDex Toast] CALLED:", type, message);

//   let targetDocument: Document = document;
//   try {
//     if (window.top && window.top.document) {
//       targetDocument = window.top.document;
//     }
//   } catch {
//     targetDocument = document;
//   }

//   // Inject styles once per document
//   ensureStyles(targetDocument);

//   const existingToast = targetDocument.getElementById("signdex-toast-root");
//   if (existingToast) {
//     existingToast.remove();
//   }

//   if (toastTimer !== undefined) {
//     window.clearTimeout(toastTimer);
//     toastTimer = undefined;
//   }

//   // ─── Icon per type ───
//   let typeIcon = "i";
//   if (type === "success") typeIcon = "✓";
//   else if (type === "error") typeIcon = "×";
//   else if (type === "warning") typeIcon = "!";

//   // ═══════════════════════════════════════════════════════════
//   // ROOT
//   // ═══════════════════════════════════════════════════════════
//   const root = targetDocument.createElement("div");
//   root.id = "signdex-toast-root";

//   // ═══════════════════════════════════════════════════════════
//   // TOAST
//   // ═══════════════════════════════════════════════════════════
//   const toast = targetDocument.createElement("div");
//   toast.className = `signdex-toast signdex-toast--${type}`;

//   // ═══════════════════════════════════════════════════════════
//   // ICON
//   // ═══════════════════════════════════════════════════════════
//   const icon = targetDocument.createElement("div");
//   icon.className = "signdex-toast__icon";
//   icon.textContent = typeIcon;

//   // ═══════════════════════════════════════════════════════════
//   // MESSAGE
//   // ═══════════════════════════════════════════════════════════
//   const messageElement = targetDocument.createElement("div");
//   messageElement.className = "signdex-toast__message";
//   messageElement.textContent = message;

//   // ═══════════════════════════════════════════════════════════
//   // CLOSE BUTTON
//   // ═══════════════════════════════════════════════════════════
//   const closeButton = targetDocument.createElement("button");
//   closeButton.type = "button";
//   closeButton.className = "signdex-toast__close";
//   closeButton.textContent = "×";
//   closeButton.setAttribute("aria-label", "Close notification");

//   // ═══════════════════════════════════════════════════════════
//   // PROGRESS BAR
//   // ═══════════════════════════════════════════════════════════
//   const progress = targetDocument.createElement("div");
//   progress.className = "signdex-toast__progress";
//   progress.style.transition = `transform ${duration}ms linear`;

//   // ═══════════════════════════════════════════════════════════
//   // ASSEMBLE
//   // ═══════════════════════════════════════════════════════════
//   toast.appendChild(icon);
//   toast.appendChild(messageElement);
//   toast.appendChild(closeButton);
//   toast.appendChild(progress);
//   root.appendChild(toast);
//   targetDocument.body.appendChild(root);

//   // Start progress animation
//   window.setTimeout(() => {
//     progress.style.transform = "scaleX(0)";
//   }, 20);

//   // ═══════════════════════════════════════════════════════════
//   // CLOSE
//   // ═══════════════════════════════════════════════════════════
//   const closeToast = (): void => {
//     if (!root.parentNode) return;
//     root.remove();
//     if (toastTimer !== undefined) {
//       window.clearTimeout(toastTimer);
//       toastTimer = undefined;
//     }
//   };

//   closeButton.addEventListener("click", closeToast);

//   toastTimer = window.setTimeout(closeToast, duration);
// }



// import './SignDexToast.scss';

// export type SignDexToastType = "success" | "error" | "warning" | "info";

// let toastTimer: number | undefined;

// export function showSignDexToast(
//   message: string,
//   type: SignDexToastType = "info",
//   duration: number = 5000
// ): void {
//   console.log("[SignDex Toast] CALLED:", type, message);

//   let targetDocument: Document = document;
//   try {
//     if (window.top && window.top.document) {
//       targetDocument = window.top.document;
//     }
//   } catch {
//     targetDocument = document;
//   }

//   // Remove existing toast
//   const existingToast = targetDocument.getElementById("signdex-toast-root");
//   if (existingToast) {
//     existingToast.remove();
//   }

//   if (toastTimer !== undefined) {
//     window.clearTimeout(toastTimer);
//     toastTimer = undefined;
//   }

//   // ─── Icon per type ───
//   let typeIcon = "i";
//   if (type === "success") typeIcon = "✓";
//   else if (type === "error") typeIcon = "×";
//   else if (type === "warning") typeIcon = "!";

//   // ═══════════════════════════════════════════════════════════
//   // ROOT
//   // ═══════════════════════════════════════════════════════════
//   const root = targetDocument.createElement("div");
//   root.id = "signdex-toast-root";

//   // ═══════════════════════════════════════════════════════════
//   // TOAST
//   // ═══════════════════════════════════════════════════════════
//   const toast = targetDocument.createElement("div");
//   toast.className = `signdex-toast signdex-toast--${type}`;

//   // ═══════════════════════════════════════════════════════════
//   // ICON
//   // ═══════════════════════════════════════════════════════════
//   const icon = targetDocument.createElement("div");
//   icon.className = "signdex-toast__icon";
//   icon.textContent = typeIcon;

//   // ═══════════════════════════════════════════════════════════
//   // MESSAGE
//   // ═══════════════════════════════════════════════════════════
//   const messageElement = targetDocument.createElement("div");
//   messageElement.className = "signdex-toast__message";
//   messageElement.textContent = message;

//   // ═══════════════════════════════════════════════════════════
//   // CLOSE BUTTON
//   // ═══════════════════════════════════════════════════════════
//   const closeButton = targetDocument.createElement("button");
//   closeButton.type = "button";
//   closeButton.className = "signdex-toast__close";
//   closeButton.textContent = "×";
//   closeButton.setAttribute("aria-label", "Close notification");

//   // ═══════════════════════════════════════════════════════════
//   // PROGRESS BAR
//   // ═══════════════════════════════════════════════════════════
//   const progress = targetDocument.createElement("div");
//   progress.className = "signdex-toast__progress";
//   progress.style.transition = `transform ${duration}ms linear`;

//   // ═══════════════════════════════════════════════════════════
//   // ASSEMBLE
//   // ═══════════════════════════════════════════════════════════
//   toast.appendChild(icon);
//   toast.appendChild(messageElement);
//   toast.appendChild(closeButton);
//   toast.appendChild(progress);
//   root.appendChild(toast);
//   targetDocument.body.appendChild(root);

//   // Start progress animation
//   window.setTimeout(() => {
//     progress.style.transform = "scaleX(0)";
//   }, 20);

//   // ═══════════════════════════════════════════════════════════
//   // CLOSE
//   // ═══════════════════════════════════════════════════════════
//   const closeToast = (): void => {
//     if (!root.parentNode) return;
//     root.remove();
//     if (toastTimer !== undefined) {
//       window.clearTimeout(toastTimer);
//       toastTimer = undefined;
//     }
//   };

//   closeButton.addEventListener("click", closeToast);

//   toastTimer = window.setTimeout(closeToast, duration);
// }

































// export type SignDexToastType = "success" | "error" | "warning" | "info";

// let toastTimer: number | undefined;

// export function showSignDexToast(
//   message: string,
//   type: SignDexToastType = "info",
//   duration: number = 5000
// ): void {
//   console.log("[SignDex Toast] CALLED:", type, message);

//   let targetDocument: Document = document;
//   try {
//     if (window.top && window.top.document) {
//       targetDocument = window.top.document;
//     }
//   } catch {
//     targetDocument = document;
//   }

//   const existingToast = targetDocument.getElementById("signdex-toast-root");
//   if (existingToast) {
//     existingToast.remove();
//   }

//   if (toastTimer !== undefined) {
//     window.clearTimeout(toastTimer);
//     toastTimer = undefined;
//   }

//   // ─── Colors per type ───
//   let typeColor = "#0078d4";        // info (blue)
//   let typeIcon = "i";

//   if (type === "success") {
//     typeColor = "#107c10";          // green
//     typeIcon = "✓";
//   } else if (type === "error") {
//     typeColor = "#d13438";          // red
//     typeIcon = "×";
//   } else if (type === "warning") {
//     typeColor = "#ffb900";          // amber
//     typeIcon = "!";
//   }

//   // ═══════════════════════════════════════════════════════════
//   // ROOT
//   // ═══════════════════════════════════════════════════════════
//   const root = targetDocument.createElement("div");
//   root.id = "signdex-toast-root";

//   root.style.cssText = `
//     position: fixed;
//     top: 20px;
//     right: 20px;
//     z-index: 2147483647;
//     width: 320px;
//     pointer-events: none;
//     font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Tahoma, Arial, sans-serif;
//   `;

//   // ═══════════════════════════════════════════════════════════
//   // TOAST
//   // ═══════════════════════════════════════════════════════════
//   const toast = targetDocument.createElement("div");

//   toast.style.cssText = `
//     position: relative;
//     display: flex;
//     align-items: flex-start;
//     width: 320px;
//     min-height: 60px;
//     box-sizing: border-box;
//     padding: 12px 36px 12px 12px;
//     background: #ffffff;
//     border: 1px solid #edebe9;
//     border-radius: 4px;
//     box-shadow: 0 1px 10px 0 rgba(0,0,0,0.10), 0 2px 15px 0 rgba(0,0,0,0.05);
//     font-size: 13px;
//     line-height: 1.4;
//     color: #323130;
//     pointer-events: auto;
//     overflow: hidden;
//     animation: signdex-toast-slide-in 0.3s ease-out;
//   `;

//   // ═══════════════════════════════════════════════════════════
//   // ICON (small circle with symbol)
//   // ═══════════════════════════════════════════════════════════
//   const icon = targetDocument.createElement("div");

//   icon.style.cssText = `
//     display: flex;
//     align-items: center;
//     justify-content: center;
//     flex: 0 0 20px;
//     width: 20px;
//     height: 20px;
//     margin-right: 10px;
//     margin-top: 1px;
//     border-radius: 50%;
//     background: ${typeColor};
//     color: #ffffff;
//     font-size: 13px;
//     font-weight: 700;
//     line-height: 1;
//   `;

//   icon.textContent = typeIcon;

//   // ═══════════════════════════════════════════════════════════
//   // MESSAGE
//   // ═══════════════════════════════════════════════════════════
//   const messageElement = targetDocument.createElement("div");

//   messageElement.style.cssText = `
//     flex: 1 1 auto;
//     padding-top: 1px;
//     color: #323130;
//     font-size: 13px;
//     line-height: 1.4;
//     word-break: break-word;
//   `;

//   messageElement.textContent = message;

//   // ═══════════════════════════════════════════════════════════
//   // CLOSE BUTTON
//   // ═══════════════════════════════════════════════════════════
//   const closeButton = targetDocument.createElement("button");

//   closeButton.type = "button";
//   closeButton.textContent = "×";
//   closeButton.setAttribute("aria-label", "Close notification");

//   closeButton.style.cssText = `
//     position: absolute;
//     top: 6px;
//     right: 6px;
//     width: 22px;
//     height: 22px;
//     padding: 0;
//     border: 0;
//     background: transparent;
//     color: #605e5c;
//     font-size: 14px;
//     line-height: 22px;
//     text-align: center;
//     cursor: pointer;
//     border-radius: 4px;
//     opacity: 0.6;
//     transition: opacity 0.15s ease, background 0.15s ease;
//   `;

//   closeButton.addEventListener("mouseenter", () => {
//     closeButton.style.opacity = "1";
//     closeButton.style.background = "#f3f2f1";
//   });
//   closeButton.addEventListener("mouseleave", () => {
//     closeButton.style.opacity = "0.6";
//     closeButton.style.background = "transparent";
//   });

//   // ═══════════════════════════════════════════════════════════
//   // PROGRESS BAR
//   // ═══════════════════════════════════════════════════════════
//   const progress = targetDocument.createElement("div");

//   progress.style.cssText = `
//     position: absolute;
//     left: 0;
//     bottom: 0;
//     height: 3px;
//     width: 100%;
//     background: ${typeColor};
//     opacity: 0.85;
//     transform-origin: left;
//     transform: scaleX(1);
//     transition: transform ${duration}ms linear;
//   `;

//   // ═══════════════════════════════════════════════════════════
//   // ASSEMBLE
//   // ═══════════════════════════════════════════════════════════
//   toast.appendChild(icon);
//   toast.appendChild(messageElement);
//   toast.appendChild(closeButton);
//   toast.appendChild(progress);
//   root.appendChild(toast);

//   // Inject animation keyframes once
//   const animationId = "signdex-toast-animations";
//   if (!targetDocument.getElementById(animationId)) {
//     const styleEl = targetDocument.createElement("style");
//     styleEl.id = animationId;
//     styleEl.textContent = `
//       @keyframes signdex-toast-slide-in {
//         from { opacity: 0; transform: translateX(100%); }
//         to   { opacity: 1; transform: translateX(0); }
//       }
//       @keyframes signdex-toast-slide-out {
//         from { opacity: 1; transform: translateX(0); }
//         to   { opacity: 0; transform: translateX(100%); }
//       }
//     `;
//     targetDocument.head.appendChild(styleEl);
//   }

//   targetDocument.body.appendChild(root);

//   // Start progress animation
//   window.setTimeout(() => {
//     progress.style.transform = "scaleX(0)";
//   }, 20);

//   // ═══════════════════════════════════════════════════════════
//   // CLOSE
//   // ═══════════════════════════════════════════════════════════
//   const closeToast = (): void => {
//     if (!root.parentNode) return;
//     root.remove();
//     if (toastTimer !== undefined) {
//       window.clearTimeout(toastTimer);
//       toastTimer = undefined;
//     }
//   };

//   closeButton.addEventListener("click", closeToast);

//   toastTimer = window.setTimeout(closeToast, duration);
// }























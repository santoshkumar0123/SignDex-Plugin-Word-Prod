// src/BaseDialog.ts
export interface IDialogConfiguration {
  width?: number;
  height?: number;
  containerClassName?: string;
}

export abstract class BaseDialog {
  private _dialog: Office.Dialog | null = null;
  private _closed = false;

  public domElement: HTMLElement | null = null;

  public show(): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const cfg = this.getConfig();
      const width = cfg.width ?? 30;
      const height = cfg.height ?? 50;

      const url = new URL('/dialog.html', window.location.origin);
      url.searchParams.set('dialog', this.constructor.name);
      
      if ((this as any).initialBannerMessage) {
        url.search += `&banner=${encodeURIComponent((this as any).initialBannerMessage)}`;
      }

      Office.context.ui.displayDialogAsync(
        url.toString(),
        // 👇 CHANGE THIS TO false!
        { width, height, displayInIframe: true }, 
        (result) => {
          if (result.status === Office.AsyncResultStatus.Failed) {
            reject(result.error);
            return;
          }
          this._dialog = result.value;

          this._dialog.addEventHandler(
            Office.EventType.DialogMessageReceived,
            (arg: { message: string; origin: string } | { error: number }) => {
              if ('message' in arg) {
                try {
                  const data = JSON.parse(arg.message);
                  
                  if (data.action === 'loginSuccess') {
                    if ((this as any).onLoginSuccess) {
                      (this as any).onLoginSuccess(data.user);
                    }
                    this._finish();
                  } else if (data.action === 'loginRequired') {
                    if ((this as any).onLoginRequired) {
                      (this as any).onLoginRequired();
                    }
                    this._finish();
                  } else if (data.action === 'close') {
                    // 👇 Handle the logout close command
                    this._finish();
                  }
                } catch {
                  if (arg.message === '__close__') {
                    this._finish();
                  }
                }
              }
            },
          );

          this._dialog.addEventHandler(
            Office.EventType.DialogEventReceived,
            () => {
              this._finish();
            },
          );

          resolve();
        },
      );
    });
  }

  // public close(): Promise<void> {
  //   if (!this._closed && this._dialog) {
  //     try {
  //       this._dialog.close();
  //     } catch (e) {
  //       console.warn("Dialog close error", e);
  //     }
  //     this._closed = true;
  //     this.onAfterClose?.();
  //   }
  //   return Promise.resolve();
  // }

  public close(): Promise<void> {
  if (this._closed) return Promise.resolve();

  // Called from the window that opened the dialog: we own the Office.Dialog handle
  if (this._dialog) {
    try {
      this._dialog.close();
    } catch (e) {
      console.warn("Dialog close error", e);
    }
    this._closed = true;
    this.onAfterClose?.();
    return Promise.resolve();
  }
  // Called from INSIDE the dialog window: there is no Office.Dialog handle here,
  // so ask the parent window to close us.
  try {
    Office.context.ui.messageParent(JSON.stringify({ action: "close" }));
  } catch (e) {
    console.warn("messageParent(close) failed", e);
  }
  return Promise.resolve();
}

  private _finish(): void {
    if (this._closed) return;
    this._closed = true;

    try {
      this._dialog?.close();
    } catch {
      /* already closed */
    }

    this.onAfterClose?.();
  }

  // ── Override in subclasses ──
  public abstract render(el: HTMLElement): void;
  public abstract getConfig(): IDialogConfiguration;
  protected onAfterClose?(): void;
}


























// // src/BaseDialog.ts
// export interface IDialogConfiguration {
//   width?: number;
//   height?: number;
//   containerClassName?: string;
// }

// /**
//  * Minimal BaseDialog replacement for Word add-ins.
//  */
// export abstract class BaseDialog {
//   private _dialog: Office.Dialog | null = null; // 👈 Changed from Office.UI.Dialog
//   private _closed = false;

//   public domElement: HTMLElement | null = null;

//   // Inside BaseDialog.ts

//   public show(): Promise<void> {
//     return new Promise<void>((resolve, reject) => {
//       const cfg = this.getConfig();
//       const width = cfg.width ?? 30;
//       const height = cfg.height ?? 50;

//     //   const url = new URL(window.location.href);
//     //   url.pathname = url.pathname.replace(/\/taskpane\.html$/, '/dialog.html');
//     //   url.search = `?dialog=${this.constructor.name}`;
//     // ✅ USE THIS INSTEAD
//     const url = new URL('/dialog.html', window.location.origin);
//     url.searchParams.set('dialog', this.constructor.name);
      
//       // If this is a login dialog and it has an initial banner, pass it via URL
//       if ((this as any).initialBannerMessage) {
//         url.search += `&banner=${encodeURIComponent((this as any).initialBannerMessage)}`;
//       }

//       Office.context.ui.displayDialogAsync(
//         url.toString(),
//         { width, height, displayInIframe: true },
//         (result) => {
//           if (result.status === Office.AsyncResultStatus.Failed) {
//             reject(result.error);
//             return;
//           }
//           this._dialog = result.value;

//           this._dialog.addEventHandler(
//             Office.EventType.DialogMessageReceived,
//             (arg: { message: string; origin: string } | { error: number }) => {
//               if ('message' in arg) {
//                 try {
//                   const data = JSON.parse(arg.message);
                  
//                   // Handle specific actions from the dialog
//                   if (data.action === 'loginSuccess') {
//                     // Trigger the onLoginSuccess callback on the Login dialog
//                     if ((this as any).onLoginSuccess) {
//                       (this as any).onLoginSuccess(data.user);
//                     }
//                     this._finish();
//                   } else if (data.action === 'loginRequired') {
//                     // Trigger the onLoginRequired callback on the Status dialog
//                     if ((this as any).onLoginRequired) {
//                       (this as any).onLoginRequired();
//                     }
//                     this._finish();
//                   }
//                 } catch {
//                   // If it's not JSON, check for the raw close string
//                   if (arg.message === '__close__') {
//                     this._finish();
//                   }
//                 }
//               }
//             },
//           );

//           this._dialog.addEventHandler(
//             Office.EventType.DialogEventReceived,
//             () => {
//               this._finish();
//             },
//           );

//           resolve();
//         },
//       );
//     });
//   }

//   public close(): Promise<void> {
//     if (!this._closed && this._dialog) {
//       this._finish();
//     }
//     return Promise.resolve();
//   }

//   private _finish(): void {
//     if (this._closed) return;
//     this._closed = true;

//     try {
//       this._dialog?.close();
//     } catch {
//       /* already closed */
//     }

//     this.onAfterClose?.();
//   }

//   // ── Override in subclasses ──
//   public abstract render(el: HTMLElement): void;
//   public abstract getConfig(): IDialogConfiguration;
//   protected onAfterClose?(): void;
// }
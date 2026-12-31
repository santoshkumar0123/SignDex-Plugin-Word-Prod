import SignDexLoginDialog from "../SignDexLoginDialog";
import SignDexWizardDialog from "../SignDexWizardDialog";
import SignatureStatusDialog from "../SignatureStatusDialog";
import { ISignDexSelectedFile } from "../components/SignDexWizardTypes";

/* global Office, window */
// ── Reads every slice of an Office file into one byte array ──
function readAllSlices(file: Office.File): Promise<Uint8Array> {
  const reads: Promise<Uint8Array>[] = [];
  for (let i = 0; i < file.sliceCount; i++) {
    reads.push(
      new Promise((resolve, reject) => {
        file.getSliceAsync(i, (r) => {
          if (r.status === Office.AsyncResultStatus.Succeeded) {
            resolve(new Uint8Array(r.value.data));
          } else {
            reject(new Error(r.error.message));
          }
        });
      }),
    );
  }
  return Promise.all(reads).then((parts) => {
    const total = parts.reduce((n, p) => n + p.length, 0);
    const out = new Uint8Array(total);
    let offset = 0;
    parts.forEach((p) => {
      out.set(p, offset);
      offset += p.length;
    });
    return out;
  });
}

// ── Gets the open document as "compressed" (docx) or "pdf" ──
function getDocumentBytes(type: Office.FileType): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    Office.context.document.getFileAsync(type, (result) => {
      if (result.status !== Office.AsyncResultStatus.Succeeded) {
        reject(new Error(result.error.message));
        return;
      }
      const file = result.value;
      readAllSlices(file)
        .then((bytes) => file.closeAsync(() => resolve(bytes)))
        .catch((err) => file.closeAsync(() => reject(err)));
    });
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

// ── Main: exports the open Word document as a PDF and stores it for the dialogs ──
async function getWordAsPdf(): Promise<boolean> {
  try {
    localStorage.removeItem("pdfBlobBase64");

    const bytes = await getDocumentBytes(Office.FileType.Pdf);
    // 👇 Cast to 'any' to bypass the ArrayBufferLike typing issue
    const dataUrl = await blobToDataUrl(
      new Blob([bytes as any], { type: "application/pdf" })
    );

    let docName = "Untitled.docx";
    try {
      docName = decodeURIComponent(
        Office.context.document.url?.split("/").pop() || docName,
      );
    } catch {
      /* keep default */
    }
    const pdfName = docName.replace(/\.[^./\\]+$/, "") + ".pdf";

    localStorage.setItem("pdfFileName", pdfName);
    localStorage.setItem("pdfBlobBase64", dataUrl); // throws if too big
    return true;
  } catch (error) {
    console.error("🚨 Could not export the Word document as PDF:", error);
    return false;
  }
}

Office.onReady(() => {
  (window as any).signWithSignDex = async (event?: Office.AddinCommands.Event): Promise<void> => {
    try {
      // 1. Convert to PDF BEFORE opening the login dialog
      const success = await getWordAsPdf();
      if (!success) {
        console.warn("Failed to generate PDF preview.");
      }
      const loginDialog = new SignDexLoginDialog();      
      loginDialog.onLoginSuccess = () => {
        setTimeout(async () => {
          const wizardDialog = new SignDexWizardDialog();
          
          const pdfName = localStorage.getItem("pdfFileName") || "Document.pdf";
          
          wizardDialog.selectedFile = {
            id: "",
            name: pdfName,
            size: "—",
            pageCount: "—",
            library: "Current Document",
            currentVersion: "1.0",
            sender: "You",
          } as ISignDexSelectedFile;

          await wizardDialog.show();
        }, 300);
      };

      await loginDialog.show();
    } catch (err) {
      console.error("[SignDex] Error:", err);
    } finally {
      event?.completed();
    }
  };

  // Ribbon Button 2: Signature Status
  (window as any).openSignatureStatus = async (
    event?: Office.AddinCommands.Event
  ): Promise<void> => {
    try {
      const statusDialog = new SignatureStatusDialog();

      // 👇 If session expires, close status, wait 300ms, then open login
      statusDialog.onLoginRequired = async () => {
        await statusDialog.close();

        setTimeout(async () => {
          const loginDialog = new SignDexLoginDialog();
          loginDialog.initialBannerMessage = "Your session has expired. Please sign in again.";

          loginDialog.onLoginSuccess = () => {
            // Once logged in, re-open the status dialog after a short delay
            setTimeout(() => {
              (window as any).openSignatureStatus();
            }, 300);
          };

          await loginDialog.show();
        }, 300); // 👈 300ms delay allows the status dialog to fully close
      };

      await statusDialog.show();
    } catch (err) {
      console.error("[SignDex] Status dialog error:", err);
    } finally {
      event?.completed();
    }
  };
});

import * as React from "react";
import { createRoot } from "react-dom/client";
import { initializeIcons, createTheme, loadTheme } from "@fluentui/react"; 
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

import "@fluentui/react/dist/css/fabric.min.css"; 

import SignDexLoginDialog from "../SignDexLoginDialog";
import SignDexWizardDialog from "../SignDexWizardDialog";
import SignatureStatusDialog from "../SignatureStatusDialog";
import { ISignDexSelectedFile } from "../components/SignDexWizardTypes";

import "../SignDexLoginDialog.module.scss";
import "../SignDexRecipientWizardDialog.module.scss";
import "../SignatureStatusDialog.module.scss";
import "../StatusFilterDropdown.module.scss";

/* global window, document, Office, localStorage */

// 👇 1. Create the red theme
const signDexTheme = createTheme({
  palette: {
    themePrimary: '#b82b30', 
    themeSecondary: '#b82b30',
    themeDarkAlt: '#8f1d21',
    themeDark: '#7a1518',
    themeDarker: '#5c0f12',
  },
});

// 👇 Polyfill for Promise.allSettled
if (typeof Promise.allSettled !== "function") {
  console.log("Inside typeof Promise.allSettled !== in dialog.tsx");
  (Promise as any).allSettled = function (promises: any[]) {
    return Promise.all(
      promises.map((p) =>
        Promise.resolve(p).then(
          (value) => ({ status: "fulfilled", value }),
          (reason) => ({ status: "rejected", reason })
        )
      )
    );
  };
}

Office.onReady(() => {
  initializeIcons();
  loadTheme(signDexTheme);

  const params = new URLSearchParams(window.location.search);
  const dialogName = params.get("dialog");

  const rootElement = document.getElementById("dialog-root");
  if (!rootElement) {
    console.error("[SignDex] Could not find #dialog-root in dialog.html");
    return;
  }

  const root = createRoot(rootElement);

  const toastRoot = document.createElement("div");
  document.body.appendChild(toastRoot);
  createRoot(toastRoot).render(
    <ToastContainer
      position="top-right"
      autoClose={5000}
      hideProgressBar={false}
      newestOnTop={false}
      closeOnClick
      rtl={false}
      pauseOnFocusLoss
      draggable
      pauseOnHover
    />
  );

  let instance: any = null;

  switch (dialogName) {
    case "SignDexLoginDialog": {
      const loginDialog = new SignDexLoginDialog();
      loginDialog.onLoginSuccess = (user: any) => {
        Office.context.ui.messageParent(JSON.stringify({ action: "loginSuccess", user }));
        loginDialog.close();
      };
      const banner = params.get("banner");
      if (banner) loginDialog.initialBannerMessage = decodeURIComponent(banner);
      instance = loginDialog;
      break;
    }

    case "SignDexWizardDialog": {
      const wizardDialog = new SignDexWizardDialog();
      
      // 👇 Read the REAL PDF we just generated
      const pdfBase64 = localStorage.getItem("pdfBlobBase64") || undefined;
      const pdfName = localStorage.getItem("pdfFileName") || "Contract.pdf";

      wizardDialog.selectedFile = {
        id: "",
        name: pdfName,
        size: "1.2 MB",
        pageCount: "—",
        library: "Current Document",
        currentVersion: "1.0",
        sender: "You",
        previewUrl: pdfBase64, // 👈 This is now a real PDF!
      } as ISignDexSelectedFile;
      
      instance = wizardDialog;
      break;
    }

    case "SignatureStatusDialog": {
      const statusDialog = new SignatureStatusDialog();
      statusDialog.onLoginRequired = () => {
        Office.context.ui.messageParent(JSON.stringify({ action: "loginRequired" }));
        statusDialog.close();
      };
      instance = statusDialog;
      break;
    }

    default:
      rootElement.innerHTML = `<div style="padding:20px;font-family:sans-serif;">Unknown dialog: ${dialogName}</div>`;
      return;
  }

  if (instance) {
    instance.render(rootElement);
  }
});
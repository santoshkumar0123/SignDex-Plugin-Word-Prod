// // taskpane.tsx
// import { hideTaskpane } from '../utils/utils';

// Office.onReady(() => {
//   const urlParams = new URLSearchParams(window.location.search);
//   const action = urlParams.get('action');
//   console.log("Action from URL:", action);
//   if (action === "get-content-and-show-dialog") {
//     // Immediately hide the taskpane
//     hideTaskpane();
    
//     // Get content and show dialog
//     //loadContentAndShowDialog();
//   }
// });

import { hideTaskpane } from "../utils/utils";

Office.onReady(() => {
  // Hide the task pane immediately. We only use dialogs.
  hideTaskpane();
});
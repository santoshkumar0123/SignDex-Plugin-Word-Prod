"use strict";
(globalThis["webpackChunksign_dex_word_addin"] ||= []).push([["taskpane"],{

/***/ "./src/utils/utils.ts"
/*!****************************!*\
  !*** ./src/utils/utils.ts ***!
  \****************************/
(__unused_webpack_module, __webpack_exports__, __webpack_require__) {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   hideTaskpane: () => (/* binding */ hideTaskpane)
/* harmony export */ });
function hideTaskpane() {
  Office.addin.hide();
}

/***/ },

/***/ "./src/taskpane/taskpane.html"
/*!************************************!*\
  !*** ./src/taskpane/taskpane.html ***!
  \************************************/
(__unused_webpack_module, __webpack_exports__, __webpack_require__) {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   "default": () => (__WEBPACK_DEFAULT_EXPORT__)
/* harmony export */ });
// Module
var code = `<!-- Copyright (c) Microsoft Corporation. All rights reserved. Licensed under the MIT license. -->
<!-- See LICENSE in the project root for license information -->

<!doctype html>
<html lang="en" data-framework="typescript">
<head>
    <meta charset="UTF-8" />
    <meta http-equiv="X-UA-Compatible" content="IE=Edge" />
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>SignDex Word Add-In</title>
    <!-- Office JavaScript API -->
    ${"<" + "script"} type="text/javascript" src="https://appsforoffice.microsoft.com/lib/1/hosted/office.js">${"<" + "/script"}>
</head>
<body style="width: 100%; height: 100%; margin: 0; padding: 0;">
    <div id="container"></div>
</body>
</html>`;
// Exports
/* harmony default export */ const __WEBPACK_DEFAULT_EXPORT__ = (code);

/***/ },

/***/ "./src/taskpane/taskpane.tsx"
/*!***********************************!*\
  !*** ./src/taskpane/taskpane.tsx ***!
  \***********************************/
(__unused_webpack_module, __webpack_exports__, __webpack_require__) {

__webpack_require__.r(__webpack_exports__);
/* harmony import */ var _utils_utils__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! ../utils/utils */ "./src/utils/utils.ts");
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

Office.onReady(() => {
    // Hide the task pane immediately. We only use dialogs.
    (0,_utils_utils__WEBPACK_IMPORTED_MODULE_0__.hideTaskpane)();
});


/***/ }

},
/******/ __webpack_require__ => { // webpackRuntimeModules
/******/ var __webpack_exec__ = (moduleId) => (__webpack_require__(moduleId))
/******/ var __webpack_exports__ = (__webpack_exec__("./src/taskpane/taskpane.tsx"), __webpack_exec__("./src/taskpane/taskpane.html"));
/******/ }
]);
//# sourceMappingURL=taskpane.js.map
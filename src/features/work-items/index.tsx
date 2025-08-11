import React from "react";
import ReactDOM from "react-dom/client";
import * as AzureDevOpsSDK from "azure-devops-extension-sdk";
import { PrintPdfPanel } from "./PrintPdfPanel";

AzureDevOpsSDK.init();
AzureDevOpsSDK.ready().then(() => {
  const root = ReactDOM.createRoot(document.getElementById("root")!);
  root.render(<PrintPdfPanel />);
  AzureDevOpsSDK.notifyLoadSucceeded();
});

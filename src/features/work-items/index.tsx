import React from "react";
import ReactDOM from "react-dom/client";
import * as AzureDevOpsSDK from "azure-devops-extension-sdk";
import { PrintPdfPanel } from "./PrintPdfPanel";
import { TelemetryAPI, QuickTelemetry } from "../../telemetry";

AzureDevOpsSDK.init();
AzureDevOpsSDK.ready().then(async () => {
  // Initialize telemetry system
  try {
    await TelemetryAPI.initialize(); 
    
    // Initialize enhanced telemetry session
    const { EnhancedTelemetry } = await import("../../telemetry");
    EnhancedTelemetry.initSession();
    EnhancedTelemetry.trackPageView('work-item-panel');
    
    QuickTelemetry.extensionLoaded();
  } catch (error) {
    console.warn("[PDF Extension] Telemetry initialization failed:", error);
  }

  const root = ReactDOM.createRoot(document.getElementById("root")!);
  root.render(<PrintPdfPanel />);
  AzureDevOpsSDK.notifyLoadSucceeded();
});

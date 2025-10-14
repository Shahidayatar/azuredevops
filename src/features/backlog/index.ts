import * as AzureDevOpsSDK from "azure-devops-extension-sdk";
import { BacklogExportService } from "./backlogExportService";
import { TelemetryAPI, QuickTelemetry } from "../../telemetry";

// Initialize the Azure DevOps SDK
AzureDevOpsSDK.init();

// Wait for SDK to be ready, then initialize the backlog export service
AzureDevOpsSDK.ready().then(async () => {
  // Initialize telemetry system
  try {
    await TelemetryAPI.initialize();
    
    // Initialize enhanced telemetry session
    const { EnhancedTelemetry } = await import("../../telemetry");
    EnhancedTelemetry.initSession();
    EnhancedTelemetry.trackPageView('backlog-context-menu');
    
    QuickTelemetry.extensionLoaded();
    QuickTelemetry.contextMenuUsed('export-to-pdf');
  } catch (error) {
    console.warn("[PDF Extension] Backlog telemetry initialization failed:", error);
  }

  BacklogExportService.initialize();
  AzureDevOpsSDK.notifyLoadSucceeded();
}).catch(error => {
  console.error('Failed to initialize backlog export service:', error);
  
  // Track initialization error
  TelemetryAPI.trackError('initialization-error', error.message, {
    operationName: 'backlog-service-init'
  });
  
  AzureDevOpsSDK.notifyLoadFailed(error);
});
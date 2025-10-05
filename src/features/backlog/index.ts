import * as AzureDevOpsSDK from "azure-devops-extension-sdk";
import { BacklogExportService } from "./backlogExportService";

// Initialize the Azure DevOps SDK
AzureDevOpsSDK.init();

// Wait for SDK to be ready, then initialize the backlog export service
AzureDevOpsSDK.ready().then(() => {
  BacklogExportService.initialize();
  AzureDevOpsSDK.notifyLoadSucceeded();
}).catch(error => {
  console.error('Failed to initialize backlog export service:', error);
  AzureDevOpsSDK.notifyLoadFailed(error);
});
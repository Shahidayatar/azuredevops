import * as SDK from "azure-devops-extension-sdk";
import { IWorkItemFormService, WorkItemTrackingServiceIds } from "azure-devops-extension-api/WorkItemTracking";
import { IProjectPageService, CommonServiceIds } from "azure-devops-extension-api";

/**
 * Fetches standard work item fields for current context.
 */
export const getWorkItemFields = async (
  fieldNames: string[]
): Promise<{ [key: string]: any }> => {
  await SDK.init();
  const workItemFormService = await SDK.getService<IWorkItemFormService>(WorkItemTrackingServiceIds.WorkItemFormService);
  return workItemFormService.getFieldValues(fieldNames);
};

/**
 * Fetches the current work item ID.
 */
export const getCurrentWorkItemId = async (): Promise<number> => {
  await SDK.init();
  const workItemFormService = await SDK.getService<IWorkItemFormService>(WorkItemTrackingServiceIds.WorkItemFormService);
  return workItemFormService.getId();
};

/**
 * Fetches the current project name.
 */
export const getCurrentProjectName = async (): Promise<string> => {
  await SDK.init();
  const projectPageService = await SDK.getService<IProjectPageService>(CommonServiceIds.ProjectPageService);
  const project = await projectPageService.getProject();
  return project?.name || "unknown";
};

/**
 * Fetches the Azure DevOps organization name.
 */
export const getOrganizationName = async (): Promise<string> => {
  await SDK.init();
  
  // Get organization name from the current URL
  const currentUrl = window.location.href;
  
  // Extract organization from Azure DevOps URL patterns
  // Pattern: https://dev.azure.com/{org}/{project}/...
  const azureDevOpsMatch = currentUrl.match(/https:\/\/dev\.azure\.com\/([^\/]+)/);
  if (azureDevOpsMatch) {
    return azureDevOpsMatch[1];
  }
  
  // Pattern: https://{org}.visualstudio.com/...
  const visualStudioMatch = currentUrl.match(/https:\/\/([^\.]+)\.visualstudio\.com/);
  if (visualStudioMatch) {
    return visualStudioMatch[1];
  }
  
  // Fallback: try to extract from host context
  const host = SDK.getHost();
  if ('name' in host) {
    return (host as any).name;
  }
  
  // Final fallback
  return 'unknown';
};

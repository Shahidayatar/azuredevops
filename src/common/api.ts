import * as SDK from "azure-devops-extension-sdk";
import { IWorkItemFormService, WorkItemTrackingServiceIds, WorkItemField } from "azure-devops-extension-api/WorkItemTracking";
import { IProjectPageService, CommonServiceIds } from "azure-devops-extension-api";
import { getClient } from "azure-devops-extension-api";
import { WorkItemTrackingRestClient } from "azure-devops-extension-api/WorkItemTracking";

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

/**
 * Fetches all available work item fields for the current project
 */
export const getAllWorkItemFields = async (): Promise<WorkItemField[]> => {
  await SDK.init();
  const client = getClient(WorkItemTrackingRestClient);
  const projectName = await getCurrentProjectName();
  return client.getFields(projectName);
};

/**
 * Fetches all field values for a work item, including custom fields
 */
export const getAllWorkItemFieldValues = async (): Promise<{ [key: string]: any }> => {
  await SDK.init();
  const workItemFormService = await SDK.getService<IWorkItemFormService>(WorkItemTrackingServiceIds.WorkItemFormService);
  
  // Get all available fields
  const allFields = await getAllWorkItemFields();
  const fieldNames = allFields.map(field => field.referenceName);
  
  // Fetch values for all fields
  return workItemFormService.getFieldValues(fieldNames);
};

/**
 * Get custom fields (non-system fields) for a work item
 */
export const getCustomFields = async (): Promise<{ [key: string]: any }> => {
  const allFields = await getAllWorkItemFields();
  const allFieldValues = await getAllWorkItemFieldValues();
  
  const customFields: { [key: string]: any } = {};
  
  // Filter to only include actual custom fields (fields starting with "Custom.")
  allFields.forEach(field => {
    const fieldName = field.referenceName;
    const value = allFieldValues[fieldName];
    
    // Consider a field custom if it starts with "Custom." or is clearly custom (not Microsoft/System)
    const isCustomField = fieldName.startsWith('Custom.') || 
        (!fieldName.startsWith('System.') && 
         !fieldName.startsWith('Microsoft.VSTS.') &&
         !fieldName.startsWith('Microsoft.TeamFoundation.'));
        
    if (isCustomField) {
      // Include custom fields even if they're empty, but provide a default value
      if (value !== null && value !== undefined && value !== '') {
        customFields[fieldName] = { value, displayName: field.name };
      } else if (fieldName.startsWith('Custom.')) {
        // For fields that clearly start with Custom., include them even if empty
        customFields[fieldName] = { value: value || '(No value set)', displayName: field.name };
      }
    }
  });
  
  return customFields;
};

/**
 * Get all custom fields available for a specific work item type (for UI selection)
 */
export const getAvailableCustomFields = async (workItemType?: string): Promise<WorkItemField[]> => {
  const allFields = await getAllWorkItemFields();
  
  // Filter to get only custom fields (prioritize Custom. prefixed fields)
  return allFields.filter(field => {
    const fieldName = field.referenceName;
    return fieldName.startsWith('Custom.') || 
           (!fieldName.startsWith('System.') && 
            !fieldName.startsWith('Microsoft.VSTS.') &&
            !fieldName.startsWith('Microsoft.TeamFoundation.'));
  });
};

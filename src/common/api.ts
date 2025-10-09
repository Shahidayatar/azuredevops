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
 * This now properly filters to only include fields that are actually defined for the current work item type
 */
export const getCustomFields = async (): Promise<{ [key: string]: any }> => {
  const allFields = await getAllWorkItemFields();
  const allFieldValues = await getAllWorkItemFieldValues();
  
  // Get the current work item type to filter fields appropriately
  const currentWorkItemType = allFieldValues['System.WorkItemType'];
  
  const customFields: { [key: string]: any } = {};
  
  // Get work item type definition to check which fields are actually available for this work item type
  const workItemTypeFields = await getWorkItemTypeFields(currentWorkItemType);
  const availableFieldNames = new Set(workItemTypeFields.map(field => field.referenceName));
  
  // Filter to only include actual custom fields that are available for this work item type
  allFields.forEach(field => {
    const fieldName = field.referenceName;
    const value = allFieldValues[fieldName];
    
    // Only consider fields that are actually available for this work item type
    if (!availableFieldNames.has(fieldName)) {
      return; // Skip fields not available for this work item type
    }
    
    // Consider a field custom if it starts with "Custom." or is clearly custom (not Microsoft/System)
    const isCustomField = fieldName.startsWith('Custom.') || 
        (!fieldName.startsWith('System.') && 
         !fieldName.startsWith('Microsoft.VSTS.') &&
         !fieldName.startsWith('Microsoft.TeamFoundation.'));
        
    if (isCustomField) {
      // Include ALL custom fields for this work item type, even if empty
      // This ensures custom text boxes are included even when they have no value
      customFields[fieldName] = { 
        value: value || '', // Keep empty string instead of "(No value set)" for processing
        displayName: field.name,
        fieldType: field.type?.toString() || 'string' // Include field type for rich text detection
      };
    }
  });
  
  return customFields;
};

/**
 * Get fields available for a specific work item type
 */
export const getWorkItemTypeFields = async (workItemType: string): Promise<WorkItemField[]> => {
  await SDK.init();
  const client = getClient(WorkItemTrackingRestClient);
  const projectName = await getCurrentProjectName();
  
  try {
    // Get the work item type definition which includes the fields available for this type
    const workItemTypeDefinition = await client.getWorkItemType(projectName, workItemType);
    
    // Extract field references from the work item type definition
    const fieldReferences = workItemTypeDefinition.fields || [];
    const fieldNames = fieldReferences.map((fieldRef: any) => fieldRef.referenceName);
    
    // Get the full field definitions for these fields
    const allFields = await getAllWorkItemFields();
    return allFields.filter(field => fieldNames.includes(field.referenceName));
    
  } catch (error) {
    console.warn(`Failed to get fields for work item type '${workItemType}':`, error);
    // Fallback to all fields if we can't get work item type specific fields
    return getAllWorkItemFields();
  }
};

/**
 * Get all custom fields available for a specific work item type (for UI selection)
 */
export const getAvailableCustomFields = async (workItemType?: string): Promise<WorkItemField[]> => {
  const allFields = workItemType ? await getWorkItemTypeFields(workItemType) : await getAllWorkItemFields();
  
  // Filter to get only custom fields (prioritize Custom. prefixed fields)
  return allFields.filter(field => {
    const fieldName = field.referenceName;
    return fieldName.startsWith('Custom.') || 
           (!fieldName.startsWith('System.') && 
            !fieldName.startsWith('Microsoft.VSTS.') &&
            !fieldName.startsWith('Microsoft.TeamFoundation.'));
  });
};

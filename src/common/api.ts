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

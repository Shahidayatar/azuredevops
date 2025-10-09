import * as SDK from "azure-devops-extension-sdk";
import { 
  IWorkItemFormService, 
  WorkItemTrackingServiceIds
} from "azure-devops-extension-api/WorkItemTracking";
import { 
  ComprehensiveWorkItemData, 
  WorkItemLinks, 
  WorkItemAttachment, 
  WorkItemComment as WorkItemCommentType,
  PdfTemplateType,
  INTERNAL_TEMPLATE_FIELDS 
} from './types';
import { FieldConfigurationService } from './fieldConfigurationService';
import { getCustomFields, getAllWorkItemFieldValues } from '../../common/api';

/**
 * Enhanced Work Item Service
 * Provides comprehensive work item data fetching for PDF generation
 */
export class WorkItemService {

  /**
   * Fetch comprehensive work item data based on template type
   */
  static async getWorkItemData(templateType: PdfTemplateType): Promise<ComprehensiveWorkItemData> {
    await SDK.ready();
    
    // Get the field names required for this template
    const fieldNames = FieldConfigurationService.getTemplateFieldNames(templateType);
    
    // Get basic work item data
    const workItemFormService = await SDK.getService<IWorkItemFormService>(WorkItemTrackingServiceIds.WorkItemFormService);
    const workItemId = await workItemFormService.getId();
    
    // Get all field values (including custom fields)
    const allFields = await getAllWorkItemFieldValues();
    const templateFields = await workItemFormService.getFieldValues(fieldNames);
    
    // Get custom fields for this specific work item type
    const workItemType = String(allFields[INTERNAL_TEMPLATE_FIELDS.WORK_ITEM_TYPE] || '');
    const customFields = await getCustomFields();
    
    // Get project and organization info
    const projectName = await this.getCurrentProjectName();
    const organizationName = await this.getOrganizationName();
    
    // Build the comprehensive data object
    const workItemData: ComprehensiveWorkItemData = {
      id: workItemId,
      title: String(templateFields[INTERNAL_TEMPLATE_FIELDS.TITLE] || allFields[INTERNAL_TEMPLATE_FIELDS.TITLE] || ''),
      state: String(templateFields[INTERNAL_TEMPLATE_FIELDS.STATE] || allFields[INTERNAL_TEMPLATE_FIELDS.STATE] || ''),
      workItemType: String(templateFields[INTERNAL_TEMPLATE_FIELDS.WORK_ITEM_TYPE] || allFields[INTERNAL_TEMPLATE_FIELDS.WORK_ITEM_TYPE] || ''),
      projectName,
      organizationName,
      allFields: allFields,
      customFields: customFields
    };

    // Add optional fields based on template
    if (allFields[INTERNAL_TEMPLATE_FIELDS.ASSIGNED_TO]) {
      workItemData.assignedTo = this.extractDisplayName(allFields[INTERNAL_TEMPLATE_FIELDS.ASSIGNED_TO]);
    }
    
    if (allFields[INTERNAL_TEMPLATE_FIELDS.CREATED_BY]) {
      workItemData.createdBy = this.extractDisplayName(allFields[INTERNAL_TEMPLATE_FIELDS.CREATED_BY]);
    }
    
    if (allFields[INTERNAL_TEMPLATE_FIELDS.ITERATION_PATH]) {
      workItemData.iterationPath = String(allFields[INTERNAL_TEMPLATE_FIELDS.ITERATION_PATH]);
    }
    
    if (allFields[INTERNAL_TEMPLATE_FIELDS.AREA_PATH]) {
      workItemData.areaPath = String(allFields[INTERNAL_TEMPLATE_FIELDS.AREA_PATH]);
    }
    
    if (allFields[INTERNAL_TEMPLATE_FIELDS.PRIORITY]) {
      workItemData.priority = Number(allFields[INTERNAL_TEMPLATE_FIELDS.PRIORITY]) || 0;
    }
    
    if (allFields[INTERNAL_TEMPLATE_FIELDS.TAGS]) {
      workItemData.tags = this.parseTags(String(allFields[INTERNAL_TEMPLATE_FIELDS.TAGS]));
    }
    
    if (allFields[INTERNAL_TEMPLATE_FIELDS.DESCRIPTION]) {
      workItemData.description = String(allFields[INTERNAL_TEMPLATE_FIELDS.DESCRIPTION]);
    }
    
    if (allFields[INTERNAL_TEMPLATE_FIELDS.ACCEPTANCE_CRITERIA]) {
      workItemData.acceptanceCriteria = String(allFields[INTERNAL_TEMPLATE_FIELDS.ACCEPTANCE_CRITERIA]);
    }
    
    if (allFields[INTERNAL_TEMPLATE_FIELDS.REPRODUCTION_STEPS]) {
      workItemData.reproductionSteps = String(allFields[INTERNAL_TEMPLATE_FIELDS.REPRODUCTION_STEPS]);
    }
    
    if (allFields[INTERNAL_TEMPLATE_FIELDS.CREATED_DATE]) {
      workItemData.createdDate = new Date(String(allFields[INTERNAL_TEMPLATE_FIELDS.CREATED_DATE]));
    }
    
    if (allFields[INTERNAL_TEMPLATE_FIELDS.CHANGED_DATE]) {
      workItemData.changedDate = new Date(String(allFields[INTERNAL_TEMPLATE_FIELDS.CHANGED_DATE]));
    }

    // For now, we'll start without extended data (comments, links, attachments) 
    // and add them in a future iteration
    // Placeholder for extended data - we'll implement this incrementally
    workItemData.comments = [];
    workItemData.links = {};
    workItemData.attachments = [];
    
    // Note: customFields are already populated above for all template types
    
    return workItemData;
  }

  /**
   * Helper methods
   */
  private static extractDisplayName(userField: any): string {
    if (typeof userField === 'string') {
      return userField;
    }
    if (userField && userField.displayName) {
      return userField.displayName;
    }
    return 'Unknown';
  }

  private static parseTags(tagsField: string): string[] {
    if (!tagsField) return [];
    return tagsField.split(';').map(tag => tag.trim()).filter(tag => tag.length > 0);
  }

  private static extractWorkItemIdFromUrl(url: string): number | null {
    const match = url.match(/workItems\/(\d+)$/);
    return match ? parseInt(match[1], 10) : null;
  }

  private static extractAttachmentIdFromUrl(url: string): string | null {
    const match = url.match(/attachments\/([^\/]+)$/);
    return match ? match[1] : null;
  }

  private static async getCurrentProjectName(): Promise<string> {
    try {
      const { getCurrentProjectName } = await import('../../common/api');
      return await getCurrentProjectName();
    } catch (error) {
      console.warn('Failed to get project name:', error);
      return 'unknown';
    }
  }

  private static async getOrganizationName(): Promise<string> {
    try {
      const { getOrganizationName } = await import('../../common/api');
      return await getOrganizationName();
    } catch (error) {
      console.warn('Failed to get organization name:', error);
      return 'unknown';
    }
  }
}
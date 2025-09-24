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
    
    // Get all field values
    const fields = await workItemFormService.getFieldValues(fieldNames);
    
    // Get project and organization info
    const projectName = await this.getCurrentProjectName();
    const organizationName = await this.getOrganizationName();
    
    // Build the comprehensive data object
    const workItemData: ComprehensiveWorkItemData = {
      id: workItemId,
      title: String(fields[INTERNAL_TEMPLATE_FIELDS.TITLE] || ''),
      state: String(fields[INTERNAL_TEMPLATE_FIELDS.STATE] || ''),
      workItemType: String(fields[INTERNAL_TEMPLATE_FIELDS.WORK_ITEM_TYPE] || ''),
      projectName,
      organizationName,
      allFields: fields
    };

    // Add optional fields based on template
    if (fields[INTERNAL_TEMPLATE_FIELDS.ASSIGNED_TO]) {
      workItemData.assignedTo = this.extractDisplayName(fields[INTERNAL_TEMPLATE_FIELDS.ASSIGNED_TO]);
    }
    
    if (fields[INTERNAL_TEMPLATE_FIELDS.CREATED_BY]) {
      workItemData.createdBy = this.extractDisplayName(fields[INTERNAL_TEMPLATE_FIELDS.CREATED_BY]);
    }
    
    if (fields[INTERNAL_TEMPLATE_FIELDS.ITERATION_PATH]) {
      workItemData.iterationPath = String(fields[INTERNAL_TEMPLATE_FIELDS.ITERATION_PATH]);
    }
    
    if (fields[INTERNAL_TEMPLATE_FIELDS.AREA_PATH]) {
      workItemData.areaPath = String(fields[INTERNAL_TEMPLATE_FIELDS.AREA_PATH]);
    }
    
    if (fields[INTERNAL_TEMPLATE_FIELDS.PRIORITY]) {
      workItemData.priority = Number(fields[INTERNAL_TEMPLATE_FIELDS.PRIORITY]) || 0;
    }
    
    if (fields[INTERNAL_TEMPLATE_FIELDS.TAGS]) {
      workItemData.tags = this.parseTags(String(fields[INTERNAL_TEMPLATE_FIELDS.TAGS]));
    }
    
    if (fields[INTERNAL_TEMPLATE_FIELDS.DESCRIPTION]) {
      workItemData.description = String(fields[INTERNAL_TEMPLATE_FIELDS.DESCRIPTION]);
    }
    
    if (fields[INTERNAL_TEMPLATE_FIELDS.ACCEPTANCE_CRITERIA]) {
      workItemData.acceptanceCriteria = String(fields[INTERNAL_TEMPLATE_FIELDS.ACCEPTANCE_CRITERIA]);
    }
    
    if (fields[INTERNAL_TEMPLATE_FIELDS.REPRODUCTION_STEPS]) {
      workItemData.reproductionSteps = String(fields[INTERNAL_TEMPLATE_FIELDS.REPRODUCTION_STEPS]);
    }
    
    if (fields[INTERNAL_TEMPLATE_FIELDS.CREATED_DATE]) {
      workItemData.createdDate = new Date(String(fields[INTERNAL_TEMPLATE_FIELDS.CREATED_DATE]));
    }
    
    if (fields[INTERNAL_TEMPLATE_FIELDS.CHANGED_DATE]) {
      workItemData.changedDate = new Date(String(fields[INTERNAL_TEMPLATE_FIELDS.CHANGED_DATE]));
    }

    // For now, we'll start without extended data (comments, links, attachments) 
    // and add them in a future iteration
    if (templateType === PdfTemplateType.INTERNAL) {
      // Placeholder for extended data - we'll implement this incrementally
      workItemData.comments = [];
      workItemData.links = {};
      workItemData.attachments = [];
      workItemData.customFields = {};
    }
    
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
import * as SDK from "azure-devops-extension-sdk";
import { 
  IWorkItemFormService, 
  WorkItemTrackingServiceIds
} from "azure-devops-extension-api/WorkItemTracking";
import { getClient } from "azure-devops-extension-api";
import { WorkItemTrackingRestClient, WorkItem, WorkItemRelation } from "azure-devops-extension-api/WorkItemTracking";
import { 
  ComprehensiveWorkItemData, 
  WorkItemLinks, 
  WorkItemAttachment, 
  WorkItemComment as WorkItemCommentType,
  PdfTemplateType,
  INTERNAL_TEMPLATE_FIELDS 
} from './types';
import { FieldConfigurationService } from './fieldConfigurationService';
import { getCustomFields, getAllWorkItemFieldValues, getCurrentProjectName } from '../../common/api';

/**
 * Enhanced Work Item Service
 * Provides comprehensive work item data fetching for PDF generation
 */
export class WorkItemService {

  /**
   * Fetch comprehensive work item data based on template type
   * @param templateType - The type of template being used
   * @param templateConfig - Optional template configuration (useful for custom templates with dynamic settings)
   */
  static async getWorkItemData(templateType: PdfTemplateType, templateConfig?: any): Promise<ComprehensiveWorkItemData> {
    await SDK.ready();
    
    // Use provided config or fetch default config
    const config = templateConfig || FieldConfigurationService.getTemplateConfig(templateType);
    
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

    // Fetch extended data based on template configuration
    // Use the config parameter if provided (for custom templates with user selections)
    // otherwise fetch the default config
    const effectiveConfig = config;
    
    // Debug logging to verify config
    console.log('WorkItemService.getWorkItemData - includeLinks:', effectiveConfig.includeLinks);
    console.log('WorkItemService.getWorkItemData - includeAttachments:', effectiveConfig.includeAttachments);
    
    // Fetch links (related work items) if enabled
    if (effectiveConfig.includeLinks) {
      try {
        workItemData.links = await this.getWorkItemLinks(workItemId, projectName, organizationName);
      } catch (error) {
        console.warn('Failed to fetch work item links:', error);
        workItemData.links = {};
      }
    } else {
      workItemData.links = {};
    }
    
    // Fetch attachments if enabled
    if (effectiveConfig.includeAttachments) {
      try {
        workItemData.attachments = await this.getWorkItemAttachments(workItemId, projectName);
      } catch (error) {
        console.warn('Failed to fetch work item attachments:', error);
        workItemData.attachments = [];
      }
    } else {
      workItemData.attachments = [];
    }
    
    // Fetch comments (discussion) if enabled
    if (effectiveConfig.includeComments) {
      try {
        workItemData.comments = await this.getWorkItemComments(workItemId, projectName);
      } catch (error) {
        console.warn('Failed to fetch work item comments:', error);
        workItemData.comments = [];
      }
    } else {
      workItemData.comments = [];
    }
    
    return workItemData;
  }

  /**
   * Fetch work item links (related work items)
   */
  private static async getWorkItemLinks(workItemId: number, projectName: string, organizationName: string): Promise<WorkItemLinks> {
    const client = getClient(WorkItemTrackingRestClient);
    
    // Fetch the work item with relations
    // Parameters: id, fields?, asOf?, expand?, $expand?
    const workItem = await client.getWorkItem(workItemId, undefined, undefined, undefined, 1); // expand = Relations
    
    const links: WorkItemLinks = {
      parent: [],
      children: [],
      related: []
    };
    
    if (!workItem.relations || workItem.relations.length === 0) {
      return links;
    }
    
    // Process each relation
    for (const relation of workItem.relations) {
      try {
        // Get the relation type
        const relationType = relation.rel || '';
        
        // Check if this is a work item relation
        if (relationType.includes('System.LinkTypes.')) {
          const linkedWorkItemId = this.extractWorkItemIdFromUrl(relation.url || '');
          
          if (linkedWorkItemId) {
            // Fetch the linked work item details - fetch all fields and extract what we need
            const linkedWorkItem = await client.getWorkItem(linkedWorkItemId);
            
            const linkedItemInfo = {
              id: linkedWorkItem.id || linkedWorkItemId,
              title: linkedWorkItem.fields?.['System.Title'] || 'Unknown',
              workItemType: linkedWorkItem.fields?.['System.WorkItemType'] || 'Unknown'
            };
            
            // Categorize by relation type
            if (relationType.includes('Hierarchy-Reverse')) {
              // Parent
              links.parent = links.parent || [];
              links.parent.push(linkedItemInfo);
            } else if (relationType.includes('Hierarchy-Forward')) {
              // Child
              links.children = links.children || [];
              links.children.push(linkedItemInfo);
            } else if (relationType.includes('Related')) {
              // Related
              links.related = links.related || [];
              links.related.push({
                ...linkedItemInfo,
                linkType: relationType.replace('System.LinkTypes.', '').replace('-Forward', '').replace('-Reverse', '')
              });
            }
          }
        }
      } catch (error) {
        console.warn('Failed to process relation:', relation, error);
      }
    }
    
    return links;
  }

  /**
   * Fetch work item attachments
   */
  private static async getWorkItemAttachments(workItemId: number, projectName: string): Promise<WorkItemAttachment[]> {
    const client = getClient(WorkItemTrackingRestClient);
    
    // Fetch the work item with relations (attachments are also relations)
    // Parameters: id, fields?, asOf?, expand?, $expand?
    const workItem = await client.getWorkItem(workItemId, undefined, undefined, undefined, 1); // expand = Relations
    
    const attachments: WorkItemAttachment[] = [];
    
    if (!workItem.relations || workItem.relations.length === 0) {
      return attachments;
    }
    
    // Process each relation to find attachments
    for (const relation of workItem.relations) {
      try {
        const relationType = relation.rel || '';
        
        // Check if this is an attachment relation
        if (relationType === 'AttachedFile') {
          const attachmentUrl = relation.url || '';
          const attachmentId = this.extractAttachmentIdFromUrl(attachmentUrl);
          
          if (attachmentId) {
            // Extract attachment name from attributes
            const attachmentName = (relation.attributes as any)?.name || 'Unknown attachment';
            const attachmentComment = (relation.attributes as any)?.comment || '';
            
            // Try to get file size if available
            let fileSize: number | undefined = undefined;
            if ((relation.attributes as any)?.resourceSize) {
              fileSize = parseInt((relation.attributes as any).resourceSize, 10);
            }
            
            attachments.push({
              id: attachmentId,
              name: attachmentName,
              url: attachmentUrl,
              size: fileSize,
              comment: attachmentComment
            });
          }
        }
      } catch (error) {
        console.warn('Failed to process attachment:', relation, error);
      }
    }
    
    return attachments;
  }

  /**
   * Fetch work item comments (discussion)
   */
  private static async getWorkItemComments(workItemId: number, projectName: string): Promise<WorkItemCommentType[]> {
    const client = getClient(WorkItemTrackingRestClient);
    
    try {
      // Fetch comments for the work item
      const commentsResult = await client.getComments(workItemId, projectName);
      
      const comments: WorkItemCommentType[] = [];
      
      if (commentsResult && commentsResult.comments) {
        for (const comment of commentsResult.comments) {
          // The API returns WorkItemComment objects with specific properties
          const commentData = comment as any; // Cast to any to access properties safely
          
          // Debug: log the raw comment to see its structure
          console.log('Raw comment data:', commentData);
          
          // Extract author - check multiple possible property names
          const authorDisplayName = commentData.createdBy?.displayName || 
                                   commentData.revisedBy?.displayName ||
                                   commentData.createdBy?.name ||
                                   commentData.revisedBy?.name ||
                                   'Unknown';
          
          // Extract date - use revisedDate if available, otherwise createdDate
          const commentDate = commentData.revisedDate || commentData.createdDate || new Date();
          
          comments.push({
            id: commentData.id || 0,
            text: commentData.text || '',
            createdBy: {
              displayName: authorDisplayName,
              uniqueName: commentData.createdBy?.uniqueName || commentData.revisedBy?.uniqueName || ''
            },
            createdDate: new Date(commentDate),
            modifiedBy: commentData.modifiedBy ? {
              displayName: commentData.modifiedBy.displayName || 'Unknown',
              uniqueName: commentData.modifiedBy.uniqueName || ''
            } : undefined,
            modifiedDate: commentData.modifiedDate ? new Date(commentData.modifiedDate) : undefined
          });
        }
      }
      
      return comments;
    } catch (error) {
      console.warn('Failed to fetch comments:', error);
      return [];
    }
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
import * as SDK from "azure-devops-extension-sdk";
import { WorkItemTrackingServiceIds, IWorkItemNotificationListener } from "azure-devops-extension-api/WorkItemTracking";
import { BacklogExportContext, BacklogWorkItemReference } from './types';
import { WorkItemService } from '../work-items/services';
import { PdfGenerationService } from '../work-items/pdfGenerationService';
import { FieldConfigurationService } from '../work-items/fieldConfigurationService';
import { PdfTemplateType } from '../work-items/types';

/**
 * Backlog Export Service
 * Handles PDF export functionality from the backlog view context
 * Reuses existing PDF generation infrastructure for single work items
 * Designed to be extended for multi-export functionality in the future
 */
export class BacklogExportService {

  /**
   * Initialize the backlog export service and register context menu
   */
  static async initialize(): Promise<void> {
    await SDK.ready();
    
    // Register context menu action handler
    await SDK.register(SDK.getContributionId(), {
      execute: this.handleExportToPdf.bind(this)
    });
  }

  /**
   * Main export handler called from context menu
   * Currently exports single selected work item using internal template
   */
  private static async handleExportToPdf(actionContext: any): Promise<void> {
    try {
      console.log('Export to PDF action triggered', actionContext);
      
      // Extract work item information from context
      const exportContext = await this.getExportContext(actionContext);
      
      if (!exportContext) {
        throw new Error('Unable to determine work item context for export');
      }

      // Show loading indicator (could be enhanced with proper UI feedback)
      console.log(`Exporting work item #${exportContext.selectedWorkItemId}...`);
      
      // For now, use internal template as default
      // Future enhancement: Allow template selection in context menu
      const result = await this.exportSingleWorkItem(
        exportContext.selectedWorkItemId, 
        PdfTemplateType.INTERNAL
      );
      
      if (result.success) {
        console.log(`Successfully exported work item to ${result.fileName}`);
        // Future enhancement: Show success notification
      } else {
        throw new Error(result.error || 'Export failed');
      }
      
    } catch (error) {
      console.error('Failed to export work item to PDF:', error);
      
      // Show error to user
      const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred during export';
      alert(`Export failed: ${errorMessage}`);
    }
  }

  /**
   * Export a single work item to PDF using the specified template
   * Reuses existing PDF generation infrastructure
   */
  private static async exportSingleWorkItem(
    workItemId: number, 
    templateType: PdfTemplateType = PdfTemplateType.INTERNAL
  ): Promise<{ success: boolean; fileName: string; error?: string }> {
    
    try {
      // Switch to the work item context temporarily to get its data
      // This is needed because our existing services expect work item form context
      const workItemData = await this.getWorkItemDataById(workItemId, templateType);
      
      // Get template configuration
      const templateConfig = FieldConfigurationService.getTemplateConfig(templateType);
      
      // Generate the PDF using existing service
      await PdfGenerationService.generatePdf({
        template: templateConfig,
        workItemData,
        pageSettings: {
          format: 'a4',
          orientation: 'portrait',
          margins: { top: 20, right: 20, bottom: 20, left: 20 }
        }
      });
      
      // Construct expected filename for success reporting
      const sanitizedTitle = workItemData.title.replace(/[<>:"/\\|?*]/g, "_").trim();
      const fileName = `${workItemData.projectName}_${workItemId}_${sanitizedTitle}.pdf`;
      
      return {
        success: true,
        fileName: fileName
      };
      
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error during PDF generation';
      return {
        success: false,
        fileName: '',
        error: errorMessage
      };
    }
  }

  /**
   * Get work item data by ID using Azure DevOps REST API
   * This bypasses the need for work item form context
   */
  private static async getWorkItemDataById(workItemId: number, templateType: PdfTemplateType) {
    // Import REST client
    const { getClient } = await import("azure-devops-extension-api");
    const { WorkItemTrackingRestClient } = await import("azure-devops-extension-api/WorkItemTracking");
    
    try {
      const client = getClient(WorkItemTrackingRestClient);
      
      // Get all field names needed for the template
      const fieldNames = FieldConfigurationService.getTemplateFieldNames(templateType);
      
      // Add common fields we always need
      const coreFields = [
        'System.Id',
        'System.Title', 
        'System.State',
        'System.WorkItemType',
        'System.AssignedTo',
        'System.CreatedBy',
        'System.IterationPath',
        'System.AreaPath',
        'Microsoft.VSTS.Common.Priority',
        'System.Tags',
        'System.Description',
        'Microsoft.VSTS.Common.AcceptanceCriteria',
        'Microsoft.VSTS.TCM.ReproSteps',
        'System.CreatedDate',
        'System.ChangedDate',
        'System.ChangedBy'
      ];
      
      const allFieldNames = [...fieldNames, ...coreFields]
        .filter((value, index, self) => self.indexOf(value) === index); // Remove duplicates
      
      // Fetch work item with all required fields
      const workItem = await client.getWorkItem(workItemId, undefined, undefined, undefined, 1);
      
      if (!workItem || !workItem.fields) {
        throw new Error(`Work item ${workItemId} not found or has no field data`);
      }
      
      // Get project and organization context
      const projectContext = await this.getCurrentProjectContext();
      
      // Transform REST API response to our expected format
      const workItemData = this.transformWorkItemData(workItem, projectContext);
      
      return workItemData;
      
      return workItemData;
      
    } catch (error) {
      console.error(`Failed to fetch work item ${workItemId}:`, error);
      throw new Error(`Unable to fetch work item data: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Transform work item REST API response to our ComprehensiveWorkItemData format
   */
  private static transformWorkItemData(workItem: any, projectContext: any) {
    const fields = workItem.fields || {};
    
    return {
      id: workItem.id,
      title: fields['System.Title'] || '',
      state: fields['System.State'] || '',
      workItemType: fields['System.WorkItemType'] || '',
      projectName: projectContext.projectName,
      organizationName: projectContext.organizationName,
      
      // Optional fields with safe fallbacks
      assignedTo: this.extractDisplayName(fields['System.AssignedTo']),
      createdBy: this.extractDisplayName(fields['System.CreatedBy']),
      iterationPath: fields['System.IterationPath'],
      areaPath: fields['System.AreaPath'],
      priority: fields['Microsoft.VSTS.Common.Priority'] ? Number(fields['Microsoft.VSTS.Common.Priority']) : undefined,
      tags: this.parseTags(fields['System.Tags']),
      description: fields['System.Description'],
      acceptanceCriteria: fields['Microsoft.VSTS.Common.AcceptanceCriteria'],
      reproductionSteps: fields['Microsoft.VSTS.TCM.ReproSteps'],
      createdDate: fields['System.CreatedDate'] ? new Date(fields['System.CreatedDate']) : undefined,
      changedDate: fields['System.ChangedDate'] ? new Date(fields['System.ChangedDate']) : undefined,
      
      // For backlog context, we don't fetch extended data initially to keep export fast
      comments: [],
      links: {},
      attachments: [],
      
      // Store all fields for custom field access
      allFields: fields,
      customFields: this.extractCustomFields(fields)
    };
  }

  /**
   * Extract context information from the action context provided by Azure DevOps
   */
  private static async getExportContext(actionContext: any): Promise<BacklogExportContext | null> {
    try {
      // The action context structure varies depending on how the menu was triggered
      // Try different ways to extract work item ID
      let workItemId: number | null = null;
      
      // Method 1: Direct work item ID in context
      if (actionContext.id) {
        workItemId = Number(actionContext.id);
      }
      // Method 2: Work item reference in context
      else if (actionContext.workItemId) {
        workItemId = Number(actionContext.workItemId);
      }
      // Method 3: From rows/items selection
      else if (actionContext.rows && actionContext.rows.length > 0) {
        workItemId = Number(actionContext.rows[0].id);
      }
      else if (actionContext.workItemIds && actionContext.workItemIds.length > 0) {
        workItemId = Number(actionContext.workItemIds[0]);
      }
      
      if (!workItemId || workItemId <= 0) {
        console.error('Unable to extract work item ID from context:', actionContext);
        return null;
      }
      
      // Get project context
      const projectContext = await this.getCurrentProjectContext();
      
      return {
        selectedWorkItemId: workItemId,
        selectedWorkItem: {
          id: workItemId,
          title: actionContext.title || `Work Item ${workItemId}`,
          workItemType: actionContext.workItemType || 'Unknown',
          state: actionContext.state || 'Unknown'
        },
        projectName: projectContext.projectName,
        organizationName: projectContext.organizationName
      };
      
    } catch (error) {
      console.error('Failed to extract export context:', error);
      return null;
    }
  }

  /**
   * Helper methods (reused from existing services)
   */
  private static extractDisplayName(userField: any): string | undefined {
    if (!userField) return undefined;
    if (typeof userField === 'string') return userField;
    if (userField.displayName) return userField.displayName;
    if (userField.name) return userField.name;
    return String(userField);
  }

  private static parseTags(tagsField: string | undefined): string[] | undefined {
    if (!tagsField) return undefined;
    return tagsField.split(';').map(tag => tag.trim()).filter(tag => tag.length > 0);
  }

  private static extractCustomFields(allFields: any): { [fieldName: string]: any } {
    const customFields: { [fieldName: string]: any } = {};
    
    Object.entries(allFields).forEach(([fieldName, value]) => {
      // Consider a field custom if it doesn't start with System. or Microsoft.
      const isCustomField = fieldName.startsWith('Custom.') || 
          (!fieldName.startsWith('System.') && 
           !fieldName.startsWith('Microsoft.VSTS.') &&
           !fieldName.startsWith('Microsoft.TeamFoundation.'));
      
      if (isCustomField && value !== null && value !== undefined) {
        customFields[fieldName] = value;
      }
    });
    
    return customFields;
  }

  private static async getCurrentProjectContext(): Promise<{ projectName: string; organizationName: string }> {
    try {
      // Get project name
      const { getCurrentProjectName, getOrganizationName } = await import('../../common/api');
      
      const projectName = await getCurrentProjectName();
      const organizationName = await getOrganizationName();
      
      return { projectName, organizationName };
      
    } catch (error) {
      console.error('Failed to get project context:', error);
      return {
        projectName: 'unknown',
        organizationName: 'unknown'
      };
    }
  }

  // Future methods for multi-export functionality
  
  /**
   * Export multiple work items (for future multi-export feature)
   * This method is a placeholder for when we implement bulk export
   */
  static async exportMultipleWorkItems(
    workItemIds: number[], 
    templateType: PdfTemplateType = PdfTemplateType.INTERNAL
  ): Promise<{ success: boolean; results: { id: number; success: boolean; fileName?: string; error?: string }[] }> {
    
    const results = [];
    
    for (const workItemId of workItemIds) {
      try {
        const result = await this.exportSingleWorkItem(workItemId, templateType);
        results.push({
          id: workItemId,
          success: result.success,
          fileName: result.fileName,
          error: result.error
        });
      } catch (error) {
        results.push({
          id: workItemId,
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error'
        });
      }
    }
    
    const successCount = results.filter(r => r.success).length;
    
    return {
      success: successCount > 0,
      results
    };
  }

  /**
   * Export work item with children (for future hierarchical export feature)
   * This method is a placeholder for parent-child relationship export
   */
  static async exportWithChildren(
    parentWorkItemId: number,
    templateType: PdfTemplateType = PdfTemplateType.INTERNAL
  ): Promise<{ success: boolean; parentResult: any; childResults: any[] }> {
    
    // For now, just export the parent
    const parentResult = await this.exportSingleWorkItem(parentWorkItemId, templateType);
    
    // TODO: In future iterations:
    // 1. Fetch child work items using work item relations
    // 2. Export each child to separate PDF or combine into single PDF
    // 3. Return comprehensive results
    
    return {
      success: parentResult.success,
      parentResult,
      childResults: [] // Placeholder for future implementation
    };
  }
}
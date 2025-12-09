import * as SDK from "azure-devops-extension-sdk";
import { WorkItemTrackingServiceIds, IWorkItemNotificationListener } from "azure-devops-extension-api/WorkItemTracking";
import { BacklogExportContext, BacklogWorkItemReference } from './types';
import { WorkItemService } from '../work-items/services';
import { PdfGenerationService } from '../work-items/pdfGenerationService';
import { FieldConfigurationService } from '../work-items/fieldConfigurationService';
import { PdfTemplateType } from '../work-items/types';
import { TelemetryAPI, QuickTelemetry } from '../../telemetry';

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
    
    // Get the contribution ID to determine which action was triggered
    const contributionId = SDK.getContributionId();
    
    // Register appropriate handler based on contribution ID
    if (contributionId.endsWith('exportWithChildrenToPdfAction')) {
      await SDK.register(contributionId, {
        execute: this.handleExportWithChildrenToPdf.bind(this)
      });
    } else if (contributionId.endsWith('exportSelectedToPdfAction')) {
      await SDK.register(contributionId, {
        execute: this.handleExportSelectedToPdf.bind(this)
      });
    } else {
      // Default to single work item export (existing functionality)
      await SDK.register(contributionId, {
        execute: this.handleExportToPdf.bind(this)
      });
    }
  }

  /**
   * Export handler for exporting work item with all children 
   */
  private static async handleExportWithChildrenToPdf(actionContext: any): Promise<void> {
    const startTime = Date.now();
    let exportContext: BacklogExportContext | null = null;
    
    try {
      
      // Track context menu usage
      QuickTelemetry.contextMenuUsed('export-with-children-to-pdf');
      
      // Extract work item information from context
      exportContext = await this.getExportContext(actionContext);
      
      if (!exportContext) {
        throw new Error('Unable to determine work item context for export');
      }

      // Show template selection dialog IMMEDIATELY (before fetching children)
      // Pass the work item ID so dialog can fetch children count in background
      const templateType = await this.showTemplateSelectionDialogWithCount(exportContext.selectedWorkItemId);
      
      if (!templateType) {
        return; // User cancelled template selection
      }
      
      // Now fetch children for actual export
      const childWorkItemIds = await this.getChildWorkItemIds(exportContext.selectedWorkItemId);
      
      // Export parent with all children using selected template
      const result = await this.exportWithChildren(
        exportContext.selectedWorkItemId, 
        templateType,
        childWorkItemIds
      );
      
      // Signal completion to dialog
      localStorage.setItem('pdf-generation-complete', 'true');
      
      const generationTime = Date.now() - startTime;
        
      if (result.success) {
        // Track successful PDF generation
        TelemetryAPI.trackPdfGeneration({
          templateType: templateType === PdfTemplateType.INTERNAL ? 'Internal' : 'External',
          workItemType: exportContext.selectedWorkItem.workItemType,
          workItemId: exportContext.selectedWorkItemId,
          exportMethod: 'context-menu',
          exportType: 'with-children',
          includeComments: templateType === PdfTemplateType.INTERNAL,
          includeAttachments: templateType === PdfTemplateType.INTERNAL,
          includeLinks: templateType === PdfTemplateType.INTERNAL,
          generationTimeMs: generationTime,
          estimatedFileSizeKB: result.itemCount * 50, // Rough estimate
          projectName: exportContext.projectName,
          organizationName: exportContext.organizationName,
          success: true
        });
        
        // Track feature usage
        TelemetryAPI.trackFeatureUsage('Export with Children', 'completed', {
          itemCount: result.itemCount,
          workItemType: exportContext.selectedWorkItem.workItemType,
          generationTimeMs: generationTime
        });
        
        // PDF is downloaded automatically - just close the dialog
        // No alert needed, user will see the PDF download in browser
        
      } else {
        throw new Error(result.error || 'Export with children failed');
      }
      
    } catch (error) {
      console.error('Failed to export work item with children to PDF:', error);
      
      // Restore title if error
      document.title = document.title.replace(/^⏳.*/, 'Azure DevOps');
      
      const generationTime = Date.now() - startTime;
      
      // Track failed PDF generation
      TelemetryAPI.trackPdfGeneration({
        templateType: 'Internal',
        workItemType: exportContext?.selectedWorkItem?.workItemType || 'Unknown',
        workItemId: exportContext?.selectedWorkItemId || 0,
        exportMethod: 'context-menu',
        exportType: 'with-children',
        includeComments: true,
        includeAttachments: true,
        includeLinks: true,
        generationTimeMs: generationTime,
        projectName: exportContext?.projectName || 'Unknown',
        organizationName: exportContext?.organizationName || 'Unknown',
        success: false,
        errorType: 'export-with-children-error',
        errorMessage: (error as Error).message
      });
      
      // Track the error
      TelemetryAPI.trackError('export-with-children-error', (error as Error).message, {
        operationName: 'handleExportWithChildrenToPdf',
        workItemId: exportContext?.selectedWorkItemId
      });
      
      // Show error to user
      const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred during export with children';
      alert(`❌ Export with children failed: ${errorMessage}`);
    }
  }

  /**
   * Export handler for exporting multiple selected work items
   */
  private static async handleExportSelectedToPdf(actionContext: any): Promise<void> {
    const startTime = Date.now();
    let selectedWorkItemIds: number[] | null = null;
    let projectContext: any = null;
    
    try {
      
      // Track context menu usage
      QuickTelemetry.contextMenuUsed('export-selected-to-pdf');
      
      // Extract multiple work item IDs from context
      selectedWorkItemIds = this.extractSelectedWorkItemIds(actionContext);
      
      if (!selectedWorkItemIds || selectedWorkItemIds.length === 0) {
        throw new Error('No work items selected for export');
      }

      // Get project context for telemetry
      projectContext = await this.getCurrentProjectContext();

      if (selectedWorkItemIds.length === 1) {
        // If only one item selected, treat as single export
        const result = await this.exportSingleWorkItem(selectedWorkItemIds[0], PdfTemplateType.INTERNAL);
        
        const generationTime = Date.now() - startTime;
        
        if (result.success) {
          
          // Track successful single item export
          TelemetryAPI.trackPdfGeneration({
            templateType: 'Internal',
            workItemType: 'Unknown', // We don't have work item type in context here
            workItemId: selectedWorkItemIds[0],
            exportMethod: 'context-menu',
            exportType: 'selected-items',
            includeComments: true,
            includeAttachments: true,
            includeLinks: true,
            generationTimeMs: generationTime,
            estimatedFileSizeKB: 50, // Rough estimate
            projectName: projectContext.projectName,
            organizationName: projectContext.organizationName,
            success: true
          });
          
          // PDF is downloaded automatically - no alert needed
          
        } else {
          throw new Error(result.error || 'Export failed');
        }
        return;
      }

      // Show warning if exporting many items
      if (selectedWorkItemIds.length >= 20) {
        console.warn(`⚠️ Large export: ${selectedWorkItemIds.length} work items selected`);
        const confirmLargeExport = confirm(
          `⚠️ Large Export Warning\n\n` +
          `You selected ${selectedWorkItemIds.length} work items.\n\n` +
          `Due to browser limitations, if the PDF becomes too large (>80 pages), ` +
          `it will be automatically split into multiple PDF files that will download one after another.\n\n` +
          `Do you want to continue?`
        );
        
        if (!confirmLargeExport) {
          console.log('User cancelled large export');
          return;
        }
      }
      
      // Show template selection dialog (with warning if >7 items)
      const templateType = await this.showTemplateSelectionDialog(selectedWorkItemIds.length);
      
      if (!templateType) {
        return; // User cancelled template selection
      }

      // Export all selected work items to a single PDF using selected template
      const result = await this.exportSelectedWorkItems(selectedWorkItemIds, templateType);
      
      // Signal completion to dialog
      localStorage.setItem('pdf-generation-complete', 'true');
      
      const generationTime = Date.now() - startTime;
      
      if (result.success) {
        // Track successful multi-item export
        TelemetryAPI.trackPdfGeneration({
          templateType: templateType === PdfTemplateType.INTERNAL ? 'Internal' : 'External',
          workItemType: 'Multiple', // Indicate multiple work item types
          workItemId: selectedWorkItemIds[0], // Use first ID as reference
          exportMethod: 'context-menu',
          exportType: 'selected-items',
          includeComments: true,
          includeAttachments: true,
          includeLinks: true,
          generationTimeMs: generationTime,
          estimatedFileSizeKB: result.itemCount * 50, // Rough estimate
          projectName: projectContext.projectName,
          organizationName: projectContext.organizationName,
          success: true
        });
        
        // Track feature usage
        TelemetryAPI.trackFeatureUsage('Export Selected Items', 'completed', {
          itemCount: result.itemCount,
          selectedItemIds: selectedWorkItemIds,
          generationTimeMs: generationTime
        });
        
        // PDF is downloaded automatically - just close the dialog
        // No alert needed, user will see the PDF download in browser
        
      } else {
        await this.closeProgressDialog();
        throw new Error(result.error || 'Export selected items failed');
      }
      
    } catch (error) {
      await this.closeProgressDialog();
      console.error('Failed to export selected work items to PDF:', error);
      
      const generationTime = Date.now() - startTime;
      
      // Track failed export
      TelemetryAPI.trackPdfGeneration({
        templateType: 'Internal',
        workItemType: 'Multiple',
        workItemId: selectedWorkItemIds?.[0] || 0,
        exportMethod: 'context-menu',
        exportType: 'selected-items',
        includeComments: true,
        includeAttachments: true,
        includeLinks: true,
        generationTimeMs: generationTime,
        projectName: projectContext?.projectName || 'Unknown',
        organizationName: projectContext?.organizationName || 'Unknown',
        success: false,
        errorType: 'export-selected-error',
        errorMessage: (error as Error).message
      });
      
      // Track the error
      TelemetryAPI.trackError('export-selected-error', (error as Error).message, {
        operationName: 'handleExportSelectedToPdf',
        selectedItemCount: selectedWorkItemIds?.length || 0
      });
      
      // Show error to user
      const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred during selected items export';
      alert(`Export selected items failed: ${errorMessage}`);
    }
  }

  /**
   * Show template selection dialog with background children count fetch
   */
  private static async showTemplateSelectionDialogWithCount(parentWorkItemId: number): Promise<PdfTemplateType | null> {
    try {
      const dialogService = await SDK.getService<any>("ms.vss-web.dialog-service");
      
      localStorage.removeItem('pdf-template-selection');
      localStorage.removeItem('pdf-export-item-count');
      localStorage.removeItem('pdf-export-loading-complete');
      
      // Store parent work item ID so dialog can fetch children count
      localStorage.setItem('pdf-export-parent-id', parentWorkItemId.toString());
      
      await dialogService.openDialog(
        SDK.getExtensionContext().id + ".template-selector-dialog",
        {
          title: "Select PDF Template",
          width: 880,
          height: 420, // Taller to show loading state
          resizable: false,
          buttons: []
        }
      );
      
      return new Promise<PdfTemplateType | null>((resolve) => {
        let attempts = 0;
        const maxAttempts = 600;
        
        const checkInterval = setInterval(() => {
          attempts++;
          
          const stored = localStorage.getItem('pdf-template-selection');
          
          if (stored) {
            clearInterval(checkInterval);
            localStorage.removeItem('pdf-template-selection');
            localStorage.removeItem('pdf-export-parent-id');
            localStorage.removeItem('pdf-export-loading-complete');
            
            try {
              const result = JSON.parse(stored);
              resolve(result.templateType || null);
            } catch (error) {
              resolve(null);
            }
          } else if (attempts >= maxAttempts) {
            clearInterval(checkInterval);
            localStorage.removeItem('pdf-export-parent-id');
            localStorage.removeItem('pdf-export-loading-complete');
            resolve(null);
          }
        }, 100);
      });
    } catch (error) {
      localStorage.removeItem('pdf-export-parent-id');
      localStorage.removeItem('pdf-export-loading-complete');
      return null;
    }
  }

  private static async showTemplateSelectionDialog(itemCount?: number): Promise<PdfTemplateType | null> {
    try {
      const dialogService = await SDK.getService<any>("ms.vss-web.dialog-service");
      
      localStorage.removeItem('pdf-template-selection');
      
      // Store item count for dialog to show warning if >7
      if (itemCount !== undefined && itemCount > 7) {
        localStorage.setItem('pdf-export-item-count', itemCount.toString());
      } else {
        localStorage.removeItem('pdf-export-item-count');
      }
      
      await dialogService.openDialog(
        SDK.getExtensionContext().id + ".template-selector-dialog",
        {
          title: "Select PDF Template",
          width: 880,
          height: itemCount && itemCount > 7 ? 420 : 320,
          resizable: false,
          buttons: []
        }
      );
      
      return new Promise<PdfTemplateType | null>((resolve) => {
        let attempts = 0;
        const maxAttempts = 600;
        
        const checkInterval = setInterval(() => {
          attempts++;
          
          const stored = localStorage.getItem('pdf-template-selection');
          
          if (stored) {
            clearInterval(checkInterval);
            localStorage.removeItem('pdf-template-selection');
            
            try {
              const result = JSON.parse(stored);
              resolve(result.templateType || null);
            } catch (error) {
              resolve(null);
            }
          } else if (attempts >= maxAttempts) {
            clearInterval(checkInterval);
            resolve(null);
          }
        }, 100);
      });
    } catch (error) {
      return null;
    }
  }

  /**
   * Main export handler called from context menu
   * Shows template selection dialog, then exports single work item
   */
  private static async handleExportToPdf(actionContext: any): Promise<void> {
    const startTime = Date.now();
    let exportContext: BacklogExportContext | null = null;
    
    try {
      
      // Track context menu usage
      QuickTelemetry.contextMenuUsed('export-to-pdf');
      
      // Extract work item information from context
      exportContext = await this.getExportContext(actionContext);
      
      if (!exportContext) {
        throw new Error('Unable to determine work item context for export');
      }

      // Show template selection dialog
      const templateType = await this.showTemplateSelectionDialog();
      
      if (!templateType) {
        return;
      }
      
      // Export with selected template
      const result = await this.exportSingleWorkItem(
        exportContext.selectedWorkItemId, 
        templateType
      );
      
      // Signal completion to dialog
      localStorage.setItem('pdf-generation-complete', 'true');
      
      const generationTime = Date.now() - startTime;
      
      if (result.success) {
        
        // Track successful PDF generation
        TelemetryAPI.trackPdfGeneration({
          templateType: 'Internal',
          workItemType: exportContext.selectedWorkItem.workItemType,
          workItemId: exportContext.selectedWorkItemId,
          exportMethod: 'context-menu',
          exportType: 'single',
          includeComments: true, // Internal template includes comments
          includeAttachments: true, // Internal template includes attachments
          includeLinks: true, // Internal template includes links
          generationTimeMs: generationTime,
          estimatedFileSizeKB: 50, // Rough estimate for single work item
          projectName: exportContext.projectName,
          organizationName: exportContext.organizationName,
          success: true
        });
        
        // Track feature usage
        TelemetryAPI.trackFeatureUsage('Export Single Item', 'completed', {
          workItemType: exportContext.selectedWorkItem.workItemType,
          generationTimeMs: generationTime
        });
        
        // Future enhancement: Show success notification
      } else {
        throw new Error(result.error || 'Export failed');
      }
      
    } catch (error) {
      console.error('Failed to export work item to PDF:', error);
      
      // Signal completion to dialog even on error
      localStorage.setItem('pdf-generation-complete', 'true');
      
      const generationTime = Date.now() - startTime;
      
      // Track failed PDF generation
      TelemetryAPI.trackPdfGeneration({
        templateType: 'Internal',
        workItemType: exportContext?.selectedWorkItem?.workItemType || 'Unknown',
        workItemId: exportContext?.selectedWorkItemId || 0,
        exportMethod: 'context-menu',
        exportType: 'single',
        includeComments: true,
        includeAttachments: true,
        includeLinks: true,
        generationTimeMs: generationTime,
        projectName: exportContext?.projectName || 'Unknown',
        organizationName: exportContext?.organizationName || 'Unknown',
        success: false,
        errorType: 'export-single-error',
        errorMessage: (error as Error).message
      });
      
      // Track the error
      TelemetryAPI.trackError('export-single-error', (error as Error).message, {
        operationName: 'handleExportToPdf',
        workItemId: exportContext?.selectedWorkItemId
      });
      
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
      const workItemData = await this.transformWorkItemData(workItem, projectContext);
      
      return workItemData;
      
    } catch (error) {
      console.error(`Failed to fetch work item ${workItemId}:`, error);
      throw new Error(`Unable to fetch work item data: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Transform work item REST API response to our ComprehensiveWorkItemData format
   */
  private static async transformWorkItemData(workItem: any, projectContext: any) {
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
      customFields: await this.extractCustomFields(fields, workItem.fields!['System.WorkItemType'])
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

  /**
   * Extract custom fields for a specific work item type
   * This ensures only fields relevant to the work item type are included
   * and includes empty text boxes
   */
  private static async extractCustomFields(allFields: any, workItemType: string): Promise<{ [fieldName: string]: any }> {
    try {
      // Import the improved API functions
      const { getWorkItemTypeFields, getAllWorkItemFields } = await import('../../common/api');
      
      // Get fields available for this specific work item type
      const workItemTypeFields = await getWorkItemTypeFields(workItemType);
      const availableFieldNames = new Set(workItemTypeFields.map((field: any) => field.referenceName));
      
      // Also get all field definitions for display names
      const allFieldDefinitions = await getAllWorkItemFields();
      const fieldDefinitionsMap = new Map(allFieldDefinitions.map(field => [field.referenceName, field]));
      
      const customFields: { [fieldName: string]: any } = {};
      
      Object.entries(allFields).forEach(([fieldName, value]) => {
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
          const fieldDefinition = fieldDefinitionsMap.get(fieldName);
          customFields[fieldName] = { 
            value: value || '', // Keep empty string instead of null for processing
            displayName: fieldDefinition?.name || fieldName,
            fieldType: fieldDefinition?.type?.toString() || 'string' // Include field type for rich text detection
          };
        }
      });
      
      return customFields;
    } catch (error) {
      console.warn(`Failed to extract custom fields for work item type '${workItemType}':`, error);
      
      // Fallback to the old method if the new approach fails
      const customFields: { [fieldName: string]: any } = {};
      
      Object.entries(allFields).forEach(([fieldName, value]) => {
        // Consider a field custom if it doesn't start with System. or Microsoft.
        const isCustomField = fieldName.startsWith('Custom.') || 
            (!fieldName.startsWith('System.') && 
             !fieldName.startsWith('Microsoft.VSTS.') &&
             !fieldName.startsWith('Microsoft.TeamFoundation.'));
        
        if (isCustomField) {
          customFields[fieldName] = {
            value: value || '', // Include even empty values
            displayName: fieldName, // Fallback display name
            fieldType: 'string' // Default field type
          };
        }
      });
      
      return customFields;
    }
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

  /**
   * Extract work item IDs from action context when multiple items are selected
   */
  private static extractSelectedWorkItemIds(actionContext: any): number[] | null {
    try {
      let workItemIds: number[] = [];
      
      // Method 1: Multiple work item IDs directly in context
      if (actionContext.workItemIds && Array.isArray(actionContext.workItemIds)) {
        workItemIds = actionContext.workItemIds.map((id: any) => Number(id)).filter((id: number) => id > 0);
      }
      // Method 2: From rows selection (common in grid views)
      else if (actionContext.rows && Array.isArray(actionContext.rows)) {
        workItemIds = actionContext.rows.map((row: any) => Number(row.id)).filter((id: number) => id > 0);
      }
      // Method 3: From workItems array
      else if (actionContext.workItems && Array.isArray(actionContext.workItems)) {
        workItemIds = actionContext.workItems.map((wi: any) => Number(wi.id)).filter((id: number) => id > 0);
      }
      // Method 4: From ids array
      else if (actionContext.ids && Array.isArray(actionContext.ids)) {
        workItemIds = actionContext.ids.map((id: any) => Number(id)).filter((id: number) => id > 0);
      }
      // Method 5: Single work item ID (fallback)
      else if (actionContext.id || actionContext.workItemId) {
        const singleId = Number(actionContext.id || actionContext.workItemId);
        if (singleId > 0) {
          workItemIds = [singleId];
        }
      }
      
      return workItemIds.length > 0 ? workItemIds : null;
      
    } catch (error) {
      console.error('Failed to extract selected work item IDs from context:', error);
      return null;
    }
  }

  /**
   * Export multiple selected work items to a single PDF
   */
  static async exportSelectedWorkItems(
    workItemIds: number[],
    templateType: PdfTemplateType = PdfTemplateType.INTERNAL
  ): Promise<{ success: boolean; fileName: string; error?: string; itemCount: number }> {
    
    try {
      
      // Get all selected work items data
      const allWorkItemsData = [];
      
      for (const workItemId of workItemIds) {
        try {
          const workItemData = await this.getWorkItemDataById(workItemId, templateType);
          allWorkItemsData.push(workItemData);
        } catch (error) {
          console.warn(`Failed to fetch data for work item #${workItemId}, skipping:`, error);
          // Continue with other work items even if one fails
        }
      }
      
      if (allWorkItemsData.length === 0) {
        throw new Error('No work item data could be retrieved for selected items');
      }
      
      // Generate combined PDF using the existing method (same as parent-children export)
      await this.generateSelectedWorkItemsPdf(allWorkItemsData, templateType);
      
      // Construct filename based on first work item and selection count
      const firstWorkItem = allWorkItemsData[0];
      const sanitizedTitle = `Selected_${allWorkItemsData.length}_Items`;
      const fileName = `${firstWorkItem.projectName}_${sanitizedTitle}.pdf`;
      
      return {
        success: true,
        fileName: fileName,
        itemCount: allWorkItemsData.length
      };
      
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error during selected items export';
      console.error('Failed to export selected work items:', error);
      
      return {
        success: false,
        fileName: '',
        error: errorMessage,
        itemCount: 0
      };
    }
  }

  /**
   * Generate a PDF document containing multiple selected work items
   * Automatically splits into multiple PDFs if page count exceeds limit
   */
  private static async generateSelectedWorkItemsPdf(
    workItemsData: any[], 
    templateType: PdfTemplateType
  ): Promise<void> {
    
    console.log(`📊 Starting PDF generation for ${workItemsData.length} work items`);
    
    // Import required services
    const { PdfGenerationService } = await import('../work-items/pdfGenerationService');
    const { FieldConfigurationService } = await import('../work-items/fieldConfigurationService');
    const { jsPDF } = await import('jspdf');
    const { generatePdfFilename } = await import('../../common/utils');
    
    // Get template configuration
    const templateConfig = FieldConfigurationService.getTemplateConfig(templateType);
    
    // Configuration for splitting PDFs
    const MAX_PAGES_PER_PDF = 80; // Split when reaching ~80 pages
    const firstWorkItem = workItemsData[0];
    
    // Check if we need to warn about multiple PDFs
    if (workItemsData.length >= 20) {
      console.warn(`⚠️ Large export detected (${workItemsData.length} items). PDFs will be automatically split if size exceeds ${MAX_PAGES_PER_PDF} pages.`);
    }
    
    const margin = { top: 20, right: 20, bottom: 20, left: 20 };
    let currentDoc: any = null;
    let pdfPartNumber = 1;
    let itemsInCurrentPdf = 0;
    let startItemIndex = 0;
    
    // Helper function to create a new PDF document
    const createNewPdf = () => {
      console.log(`📄 Creating new PDF document (Part ${pdfPartNumber})`);
      const doc = new jsPDF({ 
        unit: "mm", 
        format: "a4", 
        orientation: "portrait" 
      });
      // Keep the default first page - we'll use it for the first work item
      return doc;
    };
    
    // Helper function to save current PDF
    const saveCurrentPdf = (doc: any, partNumber: number, startIdx: number, endIdx: number) => {
      const pageCount = doc.getNumberOfPages();
      console.log(`💾 Saving PDF Part ${partNumber}: Items ${startIdx + 1}-${endIdx} (${endIdx - startIdx} items, ${pageCount} pages)`);
      
      // Update progress
      localStorage.setItem('pdf-generation-progress', JSON.stringify({
        message: `Downloading PDF${workItemsData.length >= 80 ? ` Part ${partNumber}` : ''}...`,
        details: `${pageCount} pages • ${endIdx - startIdx} work items`
      }));
      
      const fileName = generatePdfFilename(
        firstWorkItem.projectName, 
        0,
        workItemsData.length > 1 
          ? `Selected_${workItemsData.length}_Items_Part${partNumber}`
          : `Selected_${workItemsData.length}_Items`
      );
      
      try {
        doc.save(fileName);
        console.log(`✅ Successfully saved ${fileName}`);
      } catch (error) {
        console.error(`❌ Error saving ${fileName}:`, error);
        throw error;
      }
    };
    
    // Create first PDF
    currentDoc = createNewPdf();
    
    const pageWidth = currentDoc.internal.pageSize.getWidth();
    const pageHeight = currentDoc.internal.pageSize.getHeight();
    const contentWidth = pageWidth - margin.left - margin.right;
    
    // Track if we need to add a page for the first item in a new PDF
    let isFirstItemInCurrentPdf = true;
    
    // Render each selected work item
    for (let i = 0; i < workItemsData.length; i++) {
      const workItemData = workItemsData[i];
      
      console.log(`📝 Processing work item ${i + 1}/${workItemsData.length}: #${workItemData.id} - ${workItemData.title?.substring(0, 50)}...`);
      
      // Update progress in localStorage for dialog
      localStorage.setItem('pdf-generation-progress', JSON.stringify({
        message: `Processing work items...`,
        details: `Work item ${i + 1} of ${workItemsData.length} • PDF Part ${pdfPartNumber}`
      }));
      
      // Add a new page for this work item (except for the first item in current PDF)
      if (!isFirstItemInCurrentPdf) {
        currentDoc.addPage();
      }
      isFirstItemInCurrentPdf = false;
      
      // Add a small header to indicate this is part of a selected group
      currentDoc.setFontSize(10);
      currentDoc.setTextColor(150, 150, 150);
      const headerText = `SELECTED WORK ITEM (${i + 1} of ${workItemsData.length})`;
      currentDoc.text(headerText, margin.left, margin.top - 8);
      currentDoc.setTextColor(0, 0, 0); // Reset color
      
      // Use the existing rendering methods from PdfGenerationService
      let cursorY = margin.top;
      
      try {
        // Call the same rendering methods that generatePdf() uses
        cursorY = await (PdfGenerationService as any).renderHeader(currentDoc, workItemData, templateConfig, margin.left, cursorY, contentWidth, pageHeight, margin.bottom);
        
        // Render fields by section using existing methods
        const fieldsBySection = (PdfGenerationService as any).groupFieldsBySection(templateConfig.fields);
        
        // Render metadata section
        if (fieldsBySection.has('metadata')) {
          cursorY = await (PdfGenerationService as any).renderSection(currentDoc, 'Metadata', fieldsBySection.get('metadata'), workItemData, margin.left, cursorY, contentWidth, pageHeight, margin.bottom);
        }
        
        // Render content section
        if (fieldsBySection.has('content')) {
          cursorY = await (PdfGenerationService as any).renderSection(currentDoc, 'Content', fieldsBySection.get('content'), workItemData, margin.left, cursorY, contentWidth, pageHeight, margin.bottom);
        }
        
        // Render dynamic content fields (custom textboxes and other HTML fields) - CRITICAL for full content
        cursorY = await (PdfGenerationService as any).renderDynamicContentFields(currentDoc, workItemData, templateConfig, margin.left, cursorY, contentWidth, pageHeight, margin.bottom);
        
        // Render relations section (links) if enabled
        if (templateConfig.includeLinks && workItemData.links && Object.keys(workItemData.links).length > 0) {
          cursorY = await (PdfGenerationService as any).renderRelationsSection(currentDoc, workItemData, margin.left, cursorY, contentWidth, pageHeight, margin.bottom);
        }
        
        // Render comments section if enabled
        if (templateConfig.includeComments && workItemData.comments && workItemData.comments.length > 0) {
          cursorY = await (PdfGenerationService as any).renderCommentsSection(currentDoc, workItemData, margin.left, cursorY, contentWidth, pageHeight, margin.bottom);
        }
        
        // Render attachments section if enabled
        if (templateConfig.includeAttachments && workItemData.attachments && workItemData.attachments.length > 0) {
          cursorY = await (PdfGenerationService as any).renderAttachmentsSection(currentDoc, workItemData, margin.left, cursorY, contentWidth, pageHeight, margin.bottom);
        }
        
        // Render custom fields section
        if (workItemData.customFields && Object.keys(workItemData.customFields).length > 0) {
          cursorY = await (PdfGenerationService as any).renderCustomFieldsSectionDirect(currentDoc, workItemData.customFields, margin.left, cursorY, contentWidth, pageHeight, margin.bottom);
        }
        
        itemsInCurrentPdf++;
        
        // Check if we need to split after this work item
        const currentPageCount = currentDoc.getNumberOfPages();
        console.log(`   📄 Current PDF has ${currentPageCount} pages after adding work item ${i + 1}`);
        
        // If we've exceeded the page limit AND there are more items to process
        if (currentPageCount >= MAX_PAGES_PER_PDF && i < workItemsData.length - 1) {
          console.warn(`⚠️ Page limit reached (${currentPageCount} pages). Splitting to new PDF...`);
          
          // Save current PDF
          saveCurrentPdf(currentDoc, pdfPartNumber, startItemIndex, i + 1);
          
          // Wait a bit between downloads to avoid browser blocking
          await new Promise(resolve => setTimeout(resolve, 500));
          
          // Create new PDF for remaining items
          pdfPartNumber++;
          startItemIndex = i + 1;
          itemsInCurrentPdf = 0;
          currentDoc = createNewPdf();
          isFirstItemInCurrentPdf = true; // Reset for new PDF
          console.log(`✅ Started new PDF (Part ${pdfPartNumber})`);
        }
        
      } catch (error) {
        console.error(`❌ Error rendering work item #${workItemData.id}:`, error);
        throw error;
      }
    }
    
    // Save the final PDF (or the only PDF if no splitting occurred)
    if (currentDoc && itemsInCurrentPdf > 0) {
      saveCurrentPdf(currentDoc, pdfPartNumber, startItemIndex, workItemsData.length);
    }
    
    // Summary log
    if (pdfPartNumber > 1) {
      console.log(`✅ Export complete! Generated ${pdfPartNumber} PDF files for ${workItemsData.length} work items`);
    } else {
      console.log(`✅ Export complete! Generated 1 PDF file for ${workItemsData.length} work items`);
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
   * Export work item with children - creates a single PDF with parent and all child work items
   * Each work item (parent + children) is rendered with the internal template
   */
  static async exportWithChildren(
    parentWorkItemId: number,
    templateType: PdfTemplateType = PdfTemplateType.INTERNAL,
    preFetchedChildIds?: number[] // Optional: pass pre-fetched child IDs to avoid fetching twice
  ): Promise<{ success: boolean; fileName: string; error?: string; itemCount: number }> {
    
    try {
      
      // Get child work item IDs (use pre-fetched if provided)
      const childWorkItemIds = preFetchedChildIds !== undefined 
        ? preFetchedChildIds 
        : await this.getChildWorkItemIds(parentWorkItemId);
      
      
      // Generate single combined PDF with parent and all children
      const result = await this.generateCombinedPdf(parentWorkItemId, childWorkItemIds, templateType);
      
      return result;
      
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error during export with children';
      console.error('Failed to export work item with children:', error);
      
      return {
        success: false,
        fileName: '',
        error: errorMessage,
        itemCount: 0
      };
    }
  }

  /**
   * Fetch child work item IDs for a given parent work item - RECURSIVELY fetches ALL descendants
   */
  private static async getChildWorkItemIds(parentWorkItemId: number): Promise<number[]> {
    const { getClient } = await import("azure-devops-extension-api");
    const { WorkItemTrackingRestClient } = await import("azure-devops-extension-api/WorkItemTracking");
    
    try {
      const client = getClient(WorkItemTrackingRestClient);
      
      // Use a Set to track all descendants and avoid duplicates
      const allDescendantIds = new Set<number>();
      
      // Queue for BFS traversal of the hierarchy
      const toProcess: number[] = [parentWorkItemId];
      const processed = new Set<number>();
      
      while (toProcess.length > 0) {
        const currentId = toProcess.shift()!;
        
        // Skip if already processed (avoid infinite loops)
        if (processed.has(currentId)) {
          continue;
        }
        processed.add(currentId);
        
        // Get work item with its relations to find children  
        const workItem = await client.getWorkItem(currentId, undefined, undefined, undefined, 1);
        
        if (workItem.relations) {
          // Look for child relationships (System.LinkTypes.Hierarchy-Forward)
          workItem.relations.forEach(relation => {
            if (relation.rel === 'System.LinkTypes.Hierarchy-Forward' && relation.url) {
              // Extract work item ID from the relation URL
              // URL format: https://dev.azure.com/{org}/{project}/_apis/wit/workItems/{id}
              const match = relation.url.match(/workItems\/(\d+)$/);
              if (match) {
                const childId = parseInt(match[1], 10);
                if (childId && childId > 0) {
                  // Add to descendants (exclude the parent itself)
                  if (childId !== parentWorkItemId) {
                    allDescendantIds.add(childId);
                  }
                  // Add to processing queue to find its children recursively
                  if (!processed.has(childId)) {
                    toProcess.push(childId);
                  }
                }
              }
            }
          });
        }
      }
      
      // Convert Set to Array maintaining order (BFS order)
      return Array.from(allDescendantIds);
      
    } catch (error) {
      console.error(`Failed to fetch child work items for #${parentWorkItemId}:`, error);
      return []; // Return empty array on error so export can still proceed with just parent
    }
  }

  /**
   * Generate a combined PDF with parent work item followed by all child work items
   * Each work item is rendered using the internal template with proper spacing
   */
  private static async generateCombinedPdf(
    parentWorkItemId: number, 
    childWorkItemIds: number[], 
    templateType: PdfTemplateType
  ): Promise<{ success: boolean; fileName: string; error?: string; itemCount: number }> {
    
    try {
      // Get all work items data (parent + children)
      const allWorkItemIds = [parentWorkItemId, ...childWorkItemIds];
      const allWorkItemsData = [];
      
      for (const workItemId of allWorkItemIds) {
        try {
          const workItemData = await this.getWorkItemDataById(workItemId, templateType);
          allWorkItemsData.push(workItemData);
        } catch (error) {
          console.warn(`Failed to fetch data for work item #${workItemId}, skipping:`, error);
          // Continue with other work items even if one fails
        }
      }
      
      if (allWorkItemsData.length === 0) {
        throw new Error('No work item data could be retrieved');
      }
      
      // Generate combined PDF using the existing PDF generation service
      await this.generateCombinedPdfDocument(allWorkItemsData, templateType);
      
      // Construct filename based on parent work item
      const parentWorkItem = allWorkItemsData[0];
      const sanitizedTitle = parentWorkItem.title.replace(/[<>:"/\\|?*]/g, "_").trim();
      const fileName = `${parentWorkItem.projectName}_${parentWorkItemId}_with_children_${sanitizedTitle}.pdf`;
      
      return {
        success: true,
        fileName: fileName,
        itemCount: allWorkItemsData.length
      };
      
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error during combined PDF generation';
      return {
        success: false,
        fileName: '',
        error: errorMessage,
        itemCount: 0
      };
    }
  }

  /**
   * Generate a single PDF document containing multiple work items (parent + children)
   * Automatically splits into multiple PDFs if page count exceeds limit
   */
  private static async generateCombinedPdfDocument(
    workItemsData: any[], 
    templateType: PdfTemplateType
  ): Promise<void> {
    
    console.log(`📊 Starting parent-children PDF generation for ${workItemsData.length} work items`);
    
    // Import required services
    const { PdfGenerationService } = await import('../work-items/pdfGenerationService');
    const { FieldConfigurationService } = await import('../work-items/fieldConfigurationService');
    const { jsPDF } = await import('jspdf');
    const { generatePdfFilename } = await import('../../common/utils');
    
    // Get template configuration
    const templateConfig = FieldConfigurationService.getTemplateConfig(templateType);
    
    // Configuration for splitting PDFs
    const MAX_PAGES_PER_PDF = 80; // Split when reaching ~80 pages
    const parentWorkItem = workItemsData[0];
    
    // Check if we need to warn about multiple PDFs
    if (workItemsData.length >= 20) {
      console.warn(`⚠️ Large export detected (${workItemsData.length} items). PDFs will be automatically split if size exceeds ${MAX_PAGES_PER_PDF} pages.`);
    }
    
    const margin = { top: 20, right: 20, bottom: 20, left: 20 };
    let currentDoc: any = null;
    let pdfPartNumber = 1;
    let itemsInCurrentPdf = 0;
    let startItemIndex = 0;
    
    // Helper function to create a new PDF document
    const createNewPdf = () => {
      console.log(`📄 Creating new PDF document (Part ${pdfPartNumber})`);
      const doc = new jsPDF({ 
        unit: "mm", 
        format: "a4", 
        orientation: "portrait" 
      });
      // Keep the default first page - we'll use it for the first work item
      return doc;
    };
    
    // Helper function to save current PDF
    const saveCurrentPdf = (doc: any, partNumber: number, startIdx: number, endIdx: number) => {
      const pageCount = doc.getNumberOfPages();
      console.log(`💾 Saving PDF Part ${partNumber}: Items ${startIdx + 1}-${endIdx} (${endIdx - startIdx} items, ${pageCount} pages)`);
      
      // Update progress
      localStorage.setItem('pdf-generation-progress', JSON.stringify({
        message: `Downloading PDF${workItemsData.length >= 80 ? ` Part ${partNumber}` : ''}...`,
        details: `${pageCount} pages • ${endIdx - startIdx} work items`
      }));
      
      const fileName = generatePdfFilename(
        parentWorkItem.projectName, 
        parentWorkItem.id,
        pdfPartNumber > 1 || workItemsData.length >= MAX_PAGES_PER_PDF
          ? `${parentWorkItem.title}_with_children_Part${partNumber}`
          : `${parentWorkItem.title}_with_children`
      );
      
      try {
        doc.save(fileName);
        console.log(`✅ Successfully saved ${fileName}`);
      } catch (error) {
        console.error(`❌ Error saving ${fileName}:`, error);
        throw error;
      }
    };
    
    // Create first PDF
    currentDoc = createNewPdf();
    
    const pageWidth = currentDoc.internal.pageSize.getWidth();
    const pageHeight = currentDoc.internal.pageSize.getHeight();
    const contentWidth = pageWidth - margin.left - margin.right;
    
    // Track if we need to add a page for the first item in a new PDF
    let isFirstItemInCurrentPdf = true;
    
    // Render each work item (parent + children)
    for (let i = 0; i < workItemsData.length; i++) {
      const workItemData = workItemsData[i];
      const isParent = i === 0;
      
      console.log(`📝 Processing ${isParent ? 'PARENT' : 'CHILD'} work item ${i + 1}/${workItemsData.length}: #${workItemData.id} - ${workItemData.title?.substring(0, 50)}...`);
      
      // Update progress in localStorage for dialog
      localStorage.setItem('pdf-generation-progress', JSON.stringify({
        message: `Processing work items...`,
        details: `Work item ${i + 1} of ${workItemsData.length} (${isParent ? 'Parent' : 'Child'}) • PDF Part ${pdfPartNumber}`
      }));
      
      // Add a new page for this work item (except for the first item in current PDF)
      if (!isFirstItemInCurrentPdf) {
        currentDoc.addPage();
      }
      isFirstItemInCurrentPdf = false;
      
      // Add a small header to indicate if this is parent or child
      currentDoc.setFontSize(10);
      currentDoc.setTextColor(150, 150, 150);
      const headerText = isParent 
        ? `PARENT WORK ITEM (${i + 1} of ${workItemsData.length})` 
        : `CHILD WORK ITEM (${i + 1} of ${workItemsData.length})`;
      currentDoc.text(headerText, margin.left, margin.top - 8);
      currentDoc.setTextColor(0, 0, 0); // Reset color
      
      // Use the existing rendering methods from PdfGenerationService
      let cursorY = margin.top;
      
      try {
        // Call the same rendering methods that generatePdf() uses
        cursorY = await (PdfGenerationService as any).renderHeader(currentDoc, workItemData, templateConfig, margin.left, cursorY, contentWidth, pageHeight, margin.bottom);
        
        // Render fields by section using existing methods
        const fieldsBySection = (PdfGenerationService as any).groupFieldsBySection(templateConfig.fields);
        
        // Render metadata section
        if (fieldsBySection.has('metadata')) {
          cursorY = await (PdfGenerationService as any).renderSection(currentDoc, 'Metadata', fieldsBySection.get('metadata'), workItemData, margin.left, cursorY, contentWidth, pageHeight, margin.bottom);
        }
        
        // Render content section
        if (fieldsBySection.has('content')) {
          cursorY = await (PdfGenerationService as any).renderSection(currentDoc, 'Content', fieldsBySection.get('content'), workItemData, margin.left, cursorY, contentWidth, pageHeight, margin.bottom);
        }
        
        // Render dynamic content fields (custom textboxes and other HTML fields) - CRITICAL for full content
        cursorY = await (PdfGenerationService as any).renderDynamicContentFields(currentDoc, workItemData, templateConfig, margin.left, cursorY, contentWidth, pageHeight, margin.bottom);
        
        // Render relations section (links) if enabled
        if (templateConfig.includeLinks && workItemData.links && Object.keys(workItemData.links).length > 0) {
          cursorY = await (PdfGenerationService as any).renderRelationsSection(currentDoc, workItemData, margin.left, cursorY, contentWidth, pageHeight, margin.bottom);
        }
        
        // Render comments section if enabled
        if (templateConfig.includeComments && workItemData.comments && workItemData.comments.length > 0) {
          cursorY = await (PdfGenerationService as any).renderCommentsSection(currentDoc, workItemData, margin.left, cursorY, contentWidth, pageHeight, margin.bottom);
        }
        
        // Render attachments section if enabled
        if (templateConfig.includeAttachments && workItemData.attachments && workItemData.attachments.length > 0) {
          cursorY = await (PdfGenerationService as any).renderAttachmentsSection(currentDoc, workItemData, margin.left, cursorY, contentWidth, pageHeight, margin.bottom);
        }
        
        // Render custom fields section
        if (workItemData.customFields && Object.keys(workItemData.customFields).length > 0) {
          cursorY = await (PdfGenerationService as any).renderCustomFieldsSectionDirect(currentDoc, workItemData.customFields, margin.left, cursorY, contentWidth, pageHeight, margin.bottom);
        }
        
        itemsInCurrentPdf++;
        
        // Check if we need to split after this work item
        const currentPageCount = currentDoc.getNumberOfPages();
        console.log(`   📄 Current PDF has ${currentPageCount} pages after adding work item ${i + 1}`);
        
        // If we've exceeded the page limit AND there are more items to process
        if (currentPageCount >= MAX_PAGES_PER_PDF && i < workItemsData.length - 1) {
          console.warn(`⚠️ Page limit reached (${currentPageCount} pages). Splitting to new PDF...`);
          
          // Save current PDF
          saveCurrentPdf(currentDoc, pdfPartNumber, startItemIndex, i + 1);
          
          // Wait a bit between downloads to avoid browser blocking
          await new Promise(resolve => setTimeout(resolve, 500));
          
          // Create new PDF for remaining items
          pdfPartNumber++;
          startItemIndex = i + 1;
          itemsInCurrentPdf = 0;
          currentDoc = createNewPdf();
          isFirstItemInCurrentPdf = true; // Reset for new PDF
          console.log(`✅ Started new PDF (Part ${pdfPartNumber})`);
        }
        
      } catch (error) {
        console.error(`❌ Error rendering work item #${workItemData.id}:`, error);
        throw error;
      }
    }
    
    // Save the final PDF (or the only PDF if no splitting occurred)
    if (currentDoc && itemsInCurrentPdf > 0) {
      saveCurrentPdf(currentDoc, pdfPartNumber, startItemIndex, workItemsData.length);
    }
    
    // Summary log
    if (pdfPartNumber > 1) {
      console.log(`✅ Parent-children export complete! Generated ${pdfPartNumber} PDF files for ${workItemsData.length} work items`);
    } else {
      console.log(`✅ Parent-children export complete! Generated 1 PDF file for ${workItemsData.length} work items`);
    }
  }
  /**
   * Show progress dialog using Azure DevOps SDK
   */
  private static progressDialogInstance: any = null;
  
  private static async showProgressDialog(itemCount: number): Promise<void> {
    try {
      const dialogService = await SDK.getService<any>("ms.vss-web.dialog-service");
      
      this.progressDialogInstance = await dialogService.openDialog(SDK.getExtensionContext().id + ".progress-dialog", {
        title: "",
        configuration: {
          itemCount: itemCount
        },
        width: 500,
        height: 350,
        resizable: false,
        buttons: []
      });
    } catch (error) {
      // Silently handle
    }
  }

  private static async closeProgressDialog(): Promise<void> {
    if (this.progressDialogInstance) {
      try {
        await new Promise(resolve => setTimeout(resolve, 500));
        this.progressDialogInstance.close();
        this.progressDialogInstance = null;
      } catch (error) {
        this.progressDialogInstance = null;
      }
    }
  }
}

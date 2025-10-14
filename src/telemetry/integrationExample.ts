/**
 * Integration Example: How to Add Telemetry to Your Existing Code
 * 
 * This file shows exactly how to integrate the telemetry system with your
 * existing PDF generation code WITHOUT modifying the core logic.
 * 
 * You can copy these patterns and add them to your existing files.
 */

// Import the telemetry API
import { TelemetryAPI, QuickTelemetry, TELEMETRY_EVENTS } from '../telemetry';
import { ComprehensiveWorkItemData, PdfGenerationOptions } from '../features/work-items/types';

/**
 * Example 1: Initialize telemetry when extension loads
 * Add this to your main extension entry point (index.html or main component)
 */
export async function initializeExtensionWithTelemetry() {
  try {
    // Initialize telemetry first
    await TelemetryAPI.initialize();
    
    // Track that extension loaded
    QuickTelemetry.extensionLoaded();
    
    console.log('Extension with telemetry initialized successfully');
  } catch (error) {
    console.error('Failed to initialize extension:', error);
    QuickTelemetry.jsError(error as Error, 'extension-initialization');
  }
}

/**
 * Example 2: Wrap your existing PDF generation with telemetry
 * Add this wrapper around your existing PdfGenerationService.generatePdf calls
 */
export async function generatePdfWithTelemetry(
  options: PdfGenerationOptions,
  workItemData: ComprehensiveWorkItemData,
  exportContext: {
    exportMethod: 'context-menu' | 'panel' | 'hub' | 'bulk-export';
    exportType: 'single' | 'with-children' | 'selected-items';
  }
): Promise<void> {
  const startTime = Date.now();
  
  try {
    // Call your existing PDF generation code - NO CHANGES NEEDED TO YOUR EXISTING CODE!
    const { PdfGenerationService } = await import('../features/work-items/pdfGenerationService');
    await PdfGenerationService.generatePdf(options);
    
    const endTime = Date.now();
    const generationTime = endTime - startTime;
    
    // Track successful PDF generation
    TelemetryAPI.trackPdfGeneration({
      templateType: options.template.type as any,
      workItemType: workItemData.workItemType || 'Unknown',
      workItemId: workItemData.id,
      exportMethod: exportContext.exportMethod,
      exportType: exportContext.exportType,
      includeComments: options.template.includeComments || false,
      includeAttachments: options.template.includeAttachments || false,
      includeLinks: options.template.includeLinks || false,
      selectedCustomFields: options.selectedCustomFields,
      generationTimeMs: generationTime,
      estimatedFileSizeKB: estimateFileSizeKB(workItemData), // Helper function below
      projectName: workItemData.projectName,
      organizationName: workItemData.organizationName,
      success: true
    });
    
    // Track performance metric
    TelemetryAPI.trackPerformance('pdf_generation', generationTime, true, {
      operationType: 'pdf-generation',
      itemCount: 1,
      dataSize: JSON.stringify(workItemData).length
    });
    
  } catch (error) {
    const endTime = Date.now();
    const generationTime = endTime - startTime;
    
    // Track failed PDF generation
    TelemetryAPI.trackPdfGeneration({
      templateType: options.template.type as any,
      workItemType: workItemData.workItemType || 'Unknown',
      workItemId: workItemData.id,
      exportMethod: exportContext.exportMethod,
      exportType: exportContext.exportType,
      includeComments: options.template.includeComments || false,
      includeAttachments: options.template.includeAttachments || false,
      includeLinks: options.template.includeLinks || false,
      selectedCustomFields: options.selectedCustomFields,
      generationTimeMs: generationTime,
      projectName: workItemData.projectName,
      organizationName: workItemData.organizationName,
      success: false,
      errorType: 'pdf-generation-error',
      errorMessage: (error as Error).message
    });
    
    // Track the error
    TelemetryAPI.trackError('pdf-generation-error', (error as Error).message, {
      operationName: 'generatePdf',
      workItemId: workItemData.id,
      templateType: options.template.type
    });
    
    // Re-throw the error so your existing error handling still works
    throw error;
  }
}

/**
 * Example 3: Track template selection
 * Add this to your TemplateSelector component
 */
export function trackTemplateSelection(templateType: string, workItemType?: string) {
  QuickTelemetry.templateSelected(templateType, workItemType);
}

/**
 * Example 4: Track custom field selection
 * Add this to your CustomFieldSelector component
 */
export function trackCustomFieldSelection(selectedFields: string[], workItemType?: string) {
  TelemetryAPI.trackCustomEvent(TELEMETRY_EVENTS.CUSTOM_FIELDS_SELECTED, {
    fieldCount: selectedFields.length,
    fields: selectedFields.join(','),
    workItemType
  });
}

/**
 * Example 5: Track user interactions
 * Add these to your UI components
 */
export function trackUserInteractions() {
  // When user opens the PDF panel
  QuickTelemetry.panelOpened('Bug'); // Pass work item type if available
  
  // When user uses context menu
  QuickTelemetry.contextMenuUsed('export-to-pdf', 'Task');
  
  // When user accesses the hub
  QuickTelemetry.hubAccessed();
  
  // Custom feature usage
  TelemetryAPI.trackFeatureUsage('Template Customization', 'field-added', {
    fieldType: 'custom',
    workItemType: 'Bug'
  });
}

/**
 * Example 6: Track API errors
 * Add this around your Azure DevOps API calls
 */
export async function azureDevOpsApiCall<T>(apiCall: () => Promise<T>, operationName: string): Promise<T> {
  const startTime = Date.now();
  
  try {
    const result = await apiCall();
    const duration = Date.now() - startTime;
    
    // Track successful API call
    TelemetryAPI.trackPerformance(`api_${operationName}`, duration, true, {
      operationType: 'api-call'
    });
    
    return result;
  } catch (error) {
    const duration = Date.now() - startTime;
    
    // Track failed API call
    TelemetryAPI.trackPerformance(`api_${operationName}`, duration, false, {
      operationType: 'api-call',
      errorType: 'api-error'
    });
    
    // Track API error
    QuickTelemetry.apiError(operationName, (error as Error).message);
    
    throw error;
  }
}

/**
 * Example 7: Set user context when available
 * Add this when you have access to Azure DevOps user context
 */
export async function setupUserContext() {
  try {
    // Get user context from Azure DevOps SDK
    const SDK = await import("azure-devops-extension-sdk");
    await SDK.ready();
    
    const user = SDK.getUser();
    
    // Get organization and project from current URL
    const currentUrl = window.location.href;
    const urlParts = currentUrl.split('/');
    const orgName = urlParts.find((part, index) => urlParts[index - 1] === 'dev.azure.com') || 'unknown-org';
    
    // Try to get project name from URL or use a default
    let projectName = 'unknown-project';
    const projectIndex = urlParts.indexOf(orgName) + 1;
    if (projectIndex < urlParts.length && urlParts[projectIndex] && !urlParts[projectIndex].startsWith('_')) {
      projectName = urlParts[projectIndex];
    }
    
    // Set user context for telemetry
    TelemetryAPI.setUserContext(
      user.id,
      orgName,
      projectName
    );
    
  } catch (error) {
    console.warn('Could not set user context for telemetry:', error);
  }
}

/**
 * Example 8: Flush telemetry when extension closes
 * Add this to your cleanup/disposal code
 */
export async function cleanupTelemetry() {
  try {
    await TelemetryAPI.flush();
    console.log('Telemetry flushed successfully');
  } catch (error) {
    console.error('Failed to flush telemetry:', error);
  }
}

/**
 * Helper function to estimate PDF file size
 */
function estimateFileSizeKB(workItemData: ComprehensiveWorkItemData): number {
  // Rough estimation based on content size
  const dataSize = JSON.stringify(workItemData).length;
  const estimatedPdfSize = dataSize * 0.5; // PDFs are typically smaller than JSON
  return Math.round(estimatedPdfSize / 1024); // Convert to KB
}

/**
 * Example integration patterns for different parts of your app:
 */

// In your main extension file (src/index.html or main component):
/*
import { initializeExtensionWithTelemetry, setupUserContext } from './path/to/this/file';

// Initialize when extension loads
initializeExtensionWithTelemetry();
setupUserContext();
*/

// In your PDF generation service:
/*
import { generatePdfWithTelemetry } from './path/to/this/file';

// Instead of calling PdfGenerationService.generatePdf directly:
await generatePdfWithTelemetry(options, workItemData, {
  exportMethod: 'context-menu',
  exportType: 'single'
});
*/

// In your template selector:
/*
import { trackTemplateSelection } from './path/to/this/file';

// When user selects a template:
trackTemplateSelection(selectedTemplate.type, currentWorkItemType);
*/

// In your API service:
/*
import { azureDevOpsApiCall } from './path/to/this/file';

// Wrap your API calls:
const workItemFields = await azureDevOpsApiCall(
  () => workItemFormService.getFieldValues(['System.Title', 'System.State']),
  'getFieldValues'
);
*/
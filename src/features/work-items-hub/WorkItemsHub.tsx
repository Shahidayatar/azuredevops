import React, { useState, useEffect, useCallback } from 'react';
import { WorkItemReference, WorkItemsFilter, HubState, ExportOptions } from './types';
import { WorkItemsHubService } from './workItemsHubService';
import { WorkItemsToolbar, WorkItemsGrid, ExportProgressDialog } from './components';
import { TelemetryAPI, QuickTelemetry } from '../../telemetry';

interface WorkItemsHubProps {
  // Props can be added here if needed
}

/**
 * Main Work Items Hub Component
 * Provides work items listing with export functionality
 */
export const WorkItemsHub: React.FC<WorkItemsHubProps> = () => {
  const [state, setState] = useState<HubState>({
    loading: true,
    workItems: [],
    totalCount: 0,
    selectedIds: new Set(),
    filter: {},
    exporting: false,
    pagination: {
      currentPage: 1,
      pageSize: 25,
      totalPages: 1
    }
  });

  // Load initial work items
  const loadWorkItems = useCallback(async (newFilter?: WorkItemsFilter, newPage?: number, newPageSize?: number) => {
    try {
      setState(prev => ({ ...prev, loading: true, error: undefined }));
      
      const filter = newFilter !== undefined ? newFilter : state.filter;
      const currentPage = newPage !== undefined ? newPage : state.pagination.currentPage;
      const pageSize = newPageSize !== undefined ? newPageSize : state.pagination.pageSize;
      
      // Calculate skip based on page
      const skip = (currentPage - 1) * pageSize;
      
      const result = await WorkItemsHubService.getWorkItems({
        filter,
        pageSize,
        skip
      });
      
      // Calculate total pages
      const totalPages = Math.ceil(result.totalCount / pageSize) || 1;
      
      setState(prev => ({
        ...prev,
        loading: false,
        workItems: result.workItems,
        totalCount: result.totalCount,
        filter,
        selectedIds: new Set(), // Clear selection when filter/page changes
        pagination: {
          currentPage,
          pageSize,
          totalPages
        }
      }));
      
    } catch (error) {
      setState(prev => ({
        ...prev,
        loading: false,
        error: error instanceof Error ? error.message : 'Failed to load work items'
      }));
    }
  }, [state.filter, state.pagination.currentPage, state.pagination.pageSize]);

  // Load work items on mount
  useEffect(() => {
    loadWorkItems();
  }, []);

  // Handle filter changes
  const handleFilterChange = useCallback((newFilter: WorkItemsFilter) => {
    loadWorkItems(newFilter, 1); // Reset to first page on filter change
  }, [loadWorkItems]);

  // Handle work item selection
  const handleSelectionChange = useCallback((selectedIds: Set<number>) => {
    setState(prev => ({ ...prev, selectedIds }));
  }, []);

  // Handle page change
  const handlePageChange = useCallback((newPage: number) => {
    loadWorkItems(undefined, newPage);
  }, [loadWorkItems]);

  // Handle page size change
  const handlePageSizeChange = useCallback((newPageSize: number) => {
    loadWorkItems(undefined, 1, newPageSize); // Reset to first page when changing page size
  }, [loadWorkItems]);

  // Handle export action
  const handleExport = useCallback(async (options: ExportOptions) => {
    const startTime = Date.now();
    let projectContext: any = null;
    
    try {
      setState(prev => ({ ...prev, exporting: true }));
      
      // Track hub export usage
      TelemetryAPI.trackFeatureUsage('Work Items Hub Export', 'started', {
        exportAll: options.exportAll,
        singlePdf: options.singlePdf,
        templateType: options.templateType
      });
      
      // Determine which items to export
      const itemsToExport = options.exportAll 
        ? state.workItems.map(wi => wi.id)
        : Array.from(options.selectedIds || state.selectedIds);
      
      if (itemsToExport.length === 0) {
        alert('Please select work items to export');
        setState(prev => ({ ...prev, exporting: false }));
        return;
      }
      
      
      // Get project context for telemetry
      try {
        const { getCurrentProjectName, getOrganizationName } = await import('../../common/api');
        projectContext = {
          projectName: await getCurrentProjectName(),
          organizationName: await getOrganizationName()
        };
      } catch (error) {
        console.warn('Failed to get project context for telemetry:', error);
        projectContext = { projectName: 'Unknown', organizationName: 'Unknown' };
      }
      
      // Use the BacklogExportService for actual export
      const { BacklogExportService } = await import('../backlog/backlogExportService');
      
      // Convert template type to PdfTemplateType
      const { PdfTemplateType } = await import('../work-items/types');
      const templateType = options.templateType === 'external' ? PdfTemplateType.EXTERNAL : PdfTemplateType.INTERNAL;
      
      if (options.singlePdf) {
        // Export selected items to a single combined PDF
        const result = await BacklogExportService.exportSelectedWorkItems(itemsToExport, templateType);
        
        const generationTime = Date.now() - startTime;
        setState(prev => ({ ...prev, exporting: false }));
        
        if (result.success) {
          
          // Track successful single PDF export
          TelemetryAPI.trackPdfGeneration({
            templateType: options.templateType === 'external' ? 'External' : 'Internal',
            workItemType: 'Multiple',
            workItemId: itemsToExport[0],
            exportMethod: 'hub',
            exportType: 'selected-items',
            includeComments: templateType === PdfTemplateType.INTERNAL,
            includeAttachments: templateType === PdfTemplateType.INTERNAL,
            includeLinks: templateType === PdfTemplateType.INTERNAL,
            generationTimeMs: generationTime,
            estimatedFileSizeKB: result.itemCount * 50,
            projectName: projectContext.projectName,
            organizationName: projectContext.organizationName,
            success: true
          });
          
          // Track feature completion
          TelemetryAPI.trackFeatureUsage('Hub Export Single PDF', 'completed', {
            itemCount: result.itemCount,
            templateType: options.templateType,
            generationTimeMs: generationTime
          });
          
          alert(`✅ Successfully exported ${result.itemCount} work items to single PDF: ${result.fileName}`);
        } else {
          console.error(`[Hub Export] Single PDF export failed:`, result.error);
          
          // Track failed export
          TelemetryAPI.trackPdfGeneration({
            templateType: options.templateType === 'external' ? 'External' : 'Internal',
            workItemType: 'Multiple',
            workItemId: itemsToExport[0],
            exportMethod: 'hub',
            exportType: 'selected-items',
            includeComments: templateType === PdfTemplateType.INTERNAL,
            includeAttachments: templateType === PdfTemplateType.INTERNAL,
            includeLinks: templateType === PdfTemplateType.INTERNAL,
            generationTimeMs: Date.now() - startTime,
            projectName: projectContext.projectName,
            organizationName: projectContext.organizationName,
            success: false,
            errorType: 'hub-single-export-error',
            errorMessage: result.error
          });
          
          alert(`❌ Export to single PDF failed: ${result.error}`);
        }
      } else {
        // Export selected items to separate PDFs (existing functionality)
        const result = await BacklogExportService.exportMultipleWorkItems(itemsToExport, templateType);
        
        const generationTime = Date.now() - startTime;
        setState(prev => ({ ...prev, exporting: false }));
        
        // Show results
        if (result.success) {
          const successCount = result.results.filter(r => r.success).length;
          const failureCount = result.results.filter(r => !r.success).length;
          
          
          // Track bulk export results
          TelemetryAPI.trackFeatureUsage('Hub Export Separate PDFs', 'completed', {
            totalItems: itemsToExport.length,
            successCount,
            failureCount,
            templateType: options.templateType,
            generationTimeMs: generationTime
          });
          
          // Track individual successful exports for telemetry
          result.results.forEach((itemResult, index) => {
            TelemetryAPI.trackPdfGeneration({
              templateType: options.templateType === 'external' ? 'External' : 'Internal',
              workItemType: 'Unknown', // We don't have work item type context in bulk export
              workItemId: itemResult.id,
              exportMethod: 'hub',
              exportType: 'single',
              includeComments: templateType === PdfTemplateType.INTERNAL,
              includeAttachments: templateType === PdfTemplateType.INTERNAL,
              includeLinks: templateType === PdfTemplateType.INTERNAL,
              generationTimeMs: Math.round(generationTime / itemsToExport.length), // Estimate per item
              estimatedFileSizeKB: 50,
              projectName: projectContext.projectName,
              organizationName: projectContext.organizationName,
              success: itemResult.success,
              errorType: itemResult.success ? undefined : 'hub-bulk-item-error',
              errorMessage: itemResult.error
            });
          });
          
          if (failureCount === 0) {
            alert(`✅ Successfully exported ${successCount} work item${successCount > 1 ? 's' : ''} to separate PDFs!`);
          } else {
            alert(`Export completed:\n✅ ${successCount} successful\n❌ ${failureCount} failed\n\nCheck console for details.`);
          }
        } else {
          console.error('[Hub Export] Bulk export failed completely');
          
          // Track complete failure
          TelemetryAPI.trackError('hub-bulk-export-error', 'Complete bulk export failure', {
            operationName: 'hubBulkExport',
            itemCount: itemsToExport.length
          });
          
          alert('❌ Export failed. Check console for details.');
        }
      }
      
    } catch (error) {
      const generationTime = Date.now() - startTime;
      setState(prev => ({ ...prev, exporting: false }));
      
      console.error('[Hub Export] Export error:', error);
      
      // Track export error
      TelemetryAPI.trackError('hub-export-error', (error as Error).message, {
        operationName: 'hubExport',
        exportOptions: options,
        generationTimeMs: generationTime
      });
      
      const errorMessage = error instanceof Error ? error.message : 'Unknown error during export';
      alert(`Export failed: ${errorMessage}`);
    }
  }, [state.selectedIds, state.workItems]);

  // Handle refresh
  const handleRefresh = useCallback(() => {
    loadWorkItems();
  }, [loadWorkItems]);

  if (state.error) {
    return (
      <div className="error-container">
        <div className="error-message">
          <strong>Error loading work items:</strong> {state.error}
        </div>
        <button onClick={handleRefresh} className="retry-button">
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="work-items-hub">
      <WorkItemsToolbar
        filter={state.filter}
        selectedCount={state.selectedIds.size}
        totalCount={state.totalCount}
        loading={state.loading}
        exporting={state.exporting}
        pagination={state.pagination}
        onFilterChange={handleFilterChange}
        onExport={handleExport}
        onRefresh={handleRefresh}
        onPageSizeChange={handlePageSizeChange}
      />
      
      <WorkItemsGrid
        workItems={state.workItems}
        selectedIds={state.selectedIds}
        loading={state.loading}
        pagination={state.pagination}
        onSelectionChange={handleSelectionChange}
        onPageChange={handlePageChange}
      />
      
      {state.exporting && (
        <ExportProgressDialog 
          onCancel={() => setState(prev => ({ ...prev, exporting: false }))}
        />
      )}
    </div>
  );
};
import React, { useState, useEffect, useCallback } from 'react';
import { WorkItemReference, WorkItemsFilter, HubState, ExportOptions } from './types';
import { WorkItemsHubService } from './workItemsHubService';
import { WorkItemsToolbar, WorkItemsGrid, ExportProgressDialog } from './components';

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
    exporting: false
  });

  // Load initial work items
  const loadWorkItems = useCallback(async (newFilter?: WorkItemsFilter) => {
    try {
      setState(prev => ({ ...prev, loading: true, error: undefined }));
      
      const filter = newFilter || state.filter;
      const result = await WorkItemsHubService.getWorkItems({
        filter,
        pageSize: 200 // Load more items for better UX
      });
      
      setState(prev => ({
        ...prev,
        loading: false,
        workItems: result.workItems,
        totalCount: result.totalCount,
        filter,
        selectedIds: new Set() // Clear selection when filter changes
      }));
      
    } catch (error) {
      setState(prev => ({
        ...prev,
        loading: false,
        error: error instanceof Error ? error.message : 'Failed to load work items'
      }));
    }
  }, [state.filter]);

  // Load work items on mount
  useEffect(() => {
    console.log('WorkItemsHub: Component mounted, loading work items...');
    loadWorkItems();
  }, []);

  // Handle filter changes
  const handleFilterChange = useCallback((newFilter: WorkItemsFilter) => {
    loadWorkItems(newFilter);
  }, [loadWorkItems]);

  // Handle work item selection
  const handleSelectionChange = useCallback((selectedIds: Set<number>) => {
    setState(prev => ({ ...prev, selectedIds }));
  }, []);

  // Handle export action
  const handleExport = useCallback(async (options: ExportOptions) => {
    try {
      setState(prev => ({ ...prev, exporting: true }));
      
      // Determine which items to export
      const itemsToExport = options.exportAll 
        ? state.workItems.map(wi => wi.id)
        : Array.from(options.selectedIds || state.selectedIds);
      
      if (itemsToExport.length === 0) {
        alert('Please select work items to export');
        setState(prev => ({ ...prev, exporting: false }));
        return;
      }
      
      // Use the BacklogExportService for actual export
      const { BacklogExportService } = await import('../backlog/backlogExportService');
      
      // Convert template type to PdfTemplateType
      const { PdfTemplateType } = await import('../work-items/types');
      const templateType = options.templateType === 'external' ? PdfTemplateType.EXTERNAL : PdfTemplateType.INTERNAL;
      
      if (options.singlePdf) {
        // Export selected items to a single combined PDF
        const result = await BacklogExportService.exportSelectedWorkItems(itemsToExport, templateType);
        
        setState(prev => ({ ...prev, exporting: false }));
        
        if (result.success) {
          alert(`✅ Successfully exported ${result.itemCount} work items to single PDF: ${result.fileName}`);
        } else {
          alert(`❌ Export to single PDF failed: ${result.error}`);
        }
      } else {
        // Export selected items to separate PDFs (existing functionality)
        const result = await BacklogExportService.exportMultipleWorkItems(itemsToExport, templateType);
        
        setState(prev => ({ ...prev, exporting: false }));
        
        // Show results
        if (result.success) {
          const successCount = result.results.filter(r => r.success).length;
          const failureCount = result.results.filter(r => !r.success).length;
          
          if (failureCount === 0) {
            alert(`✅ Successfully exported ${successCount} work item${successCount > 1 ? 's' : ''} to separate PDFs!`);
          } else {
            alert(`Export completed:\n✅ ${successCount} successful\n❌ ${failureCount} failed\n\nCheck console for details.`);
          }
        } else {
          alert('❌ Export failed. Check console for details.');
        }
      }
      
    } catch (error) {
      setState(prev => ({ ...prev, exporting: false }));
      const errorMessage = error instanceof Error ? error.message : 'Unknown error during export';
      alert(`Export failed: ${errorMessage}`);
      console.error('Export error:', error);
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
        onFilterChange={handleFilterChange}
        onExport={handleExport}
        onRefresh={handleRefresh}
      />
      
      <WorkItemsGrid
        workItems={state.workItems}
        selectedIds={state.selectedIds}
        loading={state.loading}
        onSelectionChange={handleSelectionChange}
      />
      
      {state.exporting && (
        <ExportProgressDialog 
          onCancel={() => setState(prev => ({ ...prev, exporting: false }))}
        />
      )}
    </div>
  );
};
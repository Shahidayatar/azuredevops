import React, { useState, useCallback, useEffect } from 'react';
import { WorkItemsFilter, ExportOptions, PaginationState } from '../types';
import { WorkItemsHubService } from '../workItemsHubService';
import { TelemetryAPI } from '../../../telemetry';

interface WorkItemsToolbarProps {
  filter: WorkItemsFilter;
  selectedCount: number;
  totalCount: number;
  loading: boolean;
  exporting: boolean;
  pagination: PaginationState;
  onFilterChange: (filter: WorkItemsFilter) => void;
  onExport: (options: ExportOptions) => void;
  onRefresh: () => void;
  onPageSizeChange: (pageSize: number) => void;
}

export const WorkItemsToolbar: React.FC<WorkItemsToolbarProps> = ({
  filter,
  selectedCount,
  totalCount,
  loading,
  exporting,
  pagination,
  onFilterChange,
  onExport,
  onRefresh,
  onPageSizeChange
}) => {
  const [searchText, setSearchText] = useState(filter.searchText || '');
  const [availableAssignees, setAvailableAssignees] = useState<string[]>([]);
  const [availableStates, setAvailableStates] = useState<string[]>([]);
  const [availableWorkItemTypes, setAvailableWorkItemTypes] = useState<string[]>([]);
  const [selectedAssignees, setSelectedAssignees] = useState<string[]>(filter.assignedTo || []);
  const [selectedStates, setSelectedStates] = useState<string[]>(filter.states || []);
  const [selectedWorkItemTypes, setSelectedWorkItemTypes] = useState<string[]>(filter.workItemTypes || []);

  // Load available filter options
  useEffect(() => {
    const loadFilterOptions = async () => {
      try {
        const [assignees, states, workItemTypes] = await Promise.all([
          WorkItemsHubService.getAvailableAssignees(),
          WorkItemsHubService.getWorkItemStates(),
          WorkItemsHubService.getWorkItemTypes()
        ]);
        setAvailableAssignees(assignees);
        setAvailableStates(states);
        setAvailableWorkItemTypes(workItemTypes);
      } catch (error) {
        console.error('Failed to load filter options:', error);
      }
    };

    loadFilterOptions();
  }, []);

  // Real-time search - trigger search after user stops typing
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (searchText !== filter.searchText) {
        onFilterChange({ ...filter, searchText });
      }
    }, 500); // 500ms debounce

    return () => clearTimeout(timeoutId);
  }, [searchText, filter, onFilterChange]);

  const handleSearchChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchText(e.target.value);
  }, []);



  const handleAssigneeChange = useCallback((e: React.ChangeEvent<HTMLSelectElement>) => {
    const value = e.target.value;
    const newAssignees = value === '' ? [] : [value];
    setSelectedAssignees(newAssignees);
    onFilterChange({ ...filter, assignedTo: newAssignees });
  }, [filter, onFilterChange]);

  const handleStateChange = useCallback((e: React.ChangeEvent<HTMLSelectElement>) => {
    const value = e.target.value;
    const newStates = value === '' ? [] : [value];
    setSelectedStates(newStates);
    onFilterChange({ ...filter, states: newStates });
  }, [filter, onFilterChange]);

  const handleWorkItemTypeChange = useCallback((e: React.ChangeEvent<HTMLSelectElement>) => {
    const value = e.target.value;
    const newWorkItemTypes = value === '' ? [] : [value];
    setSelectedWorkItemTypes(newWorkItemTypes);
    onFilterChange({ ...filter, workItemTypes: newWorkItemTypes });
  }, [filter, onFilterChange]);

  const handleClearFilters = useCallback(() => {
    setSearchText('');
    setSelectedAssignees([]);
    setSelectedStates([]);
    setSelectedWorkItemTypes([]);
    onFilterChange({});
  }, [onFilterChange]);

  const handleExportSelectedSeparate = useCallback(() => {
    if (selectedCount === 0) {
      alert('Please select work items to export');
      return;
    }
    
    // Track button click
    TelemetryAPI.trackFeatureUsage('Hub Export Button', 'clicked-separate', {
      selectedCount,
      templateType: 'internal'
    });
    
    onExport({ templateType: 'internal', singlePdf: false });
  }, [selectedCount, onExport]);

  const handleExportSelectedSingle = useCallback(() => {
    if (selectedCount === 0) {
      alert('Please select work items to export');
      return;
    }
    
    // Track button click
    TelemetryAPI.trackFeatureUsage('Hub Export Button', 'clicked-single', {
      selectedCount,
      templateType: 'internal'
    });
    
    onExport({ templateType: 'internal', singlePdf: true });
  }, [selectedCount, onExport]);

  const handlePageSizeChange = useCallback((e: React.ChangeEvent<HTMLSelectElement>) => {
    const newPageSize = parseInt(e.target.value, 10);
    onPageSizeChange(newPageSize);
  }, [onPageSizeChange]);

  const hasActiveFilters = searchText || selectedAssignees.length > 0 || selectedStates.length > 0 || selectedWorkItemTypes.length > 0;

  return (
    <div className="work-items-toolbar">
      <div className="toolbar-top">
        <div className="toolbar-left">
          <div className="search-form">
            <input
              type="text"
              placeholder="Search work items... (real-time)"
              value={searchText}
              onChange={handleSearchChange}
              className="search-input"
              disabled={loading}
            />
            <span className="search-icon">🔍</span>
          </div>
          
          <div className="filter-info">
            {loading ? (
              <span>Loading...</span>
            ) : (
              <span>
                {selectedCount > 0 && `${selectedCount} selected of `}
                {totalCount} work items
                {hasActiveFilters && <span className="filtered-indicator"> (filtered)</span>}
              </span>
            )}
          </div>
        </div>

        <div className="toolbar-right">
          <button
            onClick={onRefresh}
            disabled={loading || exporting}
            className="toolbar-button"
            title="Refresh work items"
          >
            🔄 Refresh
          </button>
          
          <button
            onClick={handleExportSelectedSeparate}
            disabled={loading || exporting || selectedCount === 0}
            className="toolbar-button export-button"
            title={`Export ${selectedCount} selected work item${selectedCount !== 1 ? 's' : ''} to separate PDFs`}
          >
            📄 Export Selected (Separate) ({selectedCount})
          </button>
          
          <button
            onClick={handleExportSelectedSingle}
            disabled={loading || exporting || selectedCount === 0}
            className="toolbar-button export-single-button"
            title={`Export ${selectedCount} selected work item${selectedCount !== 1 ? 's' : ''} to single PDF`}
          >
            📄 Export Selected (Single) ({selectedCount})
          </button>
        </div>
      </div>

      <div className="toolbar-filters">
        <div className="filter-group">
          <label htmlFor="type-filter">Type:</label>
          <select
            id="type-filter"
            value={selectedWorkItemTypes[0] || ''}
            onChange={handleWorkItemTypeChange}
            disabled={loading}
            className="filter-select"
          >
            <option value="">[Any]</option>
            {availableWorkItemTypes.map(type => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-group">
          <label htmlFor="assignee-filter">Assigned To:</label>
          <select
            id="assignee-filter"
            value={selectedAssignees[0] || ''}
            onChange={handleAssigneeChange}
            disabled={loading}
            className="filter-select"
          >
            <option value="">[Any]</option>
            {availableAssignees.map(assignee => (
              <option key={assignee} value={assignee}>
                {assignee}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-group">
          <label htmlFor="state-filter">State:</label>
          <select
            id="state-filter"
            value={selectedStates[0] || ''}
            onChange={handleStateChange}
            disabled={loading}
            className="filter-select"
          >
            <option value="">[Any]</option>
            {availableStates.map(state => (
              <option key={state} value={state}>
                {state}
              </option>
            ))}
          </select>
        </div>

        {hasActiveFilters && (
          <button
            onClick={handleClearFilters}
            disabled={loading}
            className="clear-filters-button"
            title="Clear all filters"
          >
            ✖️ Clear Filters
          </button>
        )}

        <div className="filter-group" style={{ marginLeft: 'auto' }}>
          <label htmlFor="page-size">Items per page:</label>
          <select
            id="page-size"
            value={pagination.pageSize}
            onChange={handlePageSizeChange}
            disabled={loading}
            className="filter-select"
          >
            <option value="25">25</option>
            <option value="50">50</option>
            <option value="100">100</option>
          </select>
        </div>
      </div>
    </div>
  );
};
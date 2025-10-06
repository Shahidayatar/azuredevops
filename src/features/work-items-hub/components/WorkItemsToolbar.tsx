import React, { useState, useCallback, useEffect } from 'react';
import { WorkItemsFilter, ExportOptions } from '../types';
import { WorkItemsHubService } from '../workItemsHubService';

interface WorkItemsToolbarProps {
  filter: WorkItemsFilter;
  selectedCount: number;
  totalCount: number;
  loading: boolean;
  exporting: boolean;
  onFilterChange: (filter: WorkItemsFilter) => void;
  onExport: (options: ExportOptions) => void;
  onRefresh: () => void;
}

export const WorkItemsToolbar: React.FC<WorkItemsToolbarProps> = ({
  filter,
  selectedCount,
  totalCount,
  loading,
  exporting,
  onFilterChange,
  onExport,
  onRefresh
}) => {
  const [searchText, setSearchText] = useState(filter.searchText || '');
  const [availableAssignees, setAvailableAssignees] = useState<string[]>([]);
  const [availableStates, setAvailableStates] = useState<string[]>([]);
  const [selectedAssignees, setSelectedAssignees] = useState<string[]>(filter.assignedTo || []);
  const [selectedStates, setSelectedStates] = useState<string[]>(filter.states || []);

  // Load available filter options
  useEffect(() => {
    const loadFilterOptions = async () => {
      try {
        const [assignees, states] = await Promise.all([
          WorkItemsHubService.getAvailableAssignees(),
          WorkItemsHubService.getWorkItemStates()
        ]);
        setAvailableAssignees(assignees);
        setAvailableStates(states);
      } catch (error) {
        console.error('Failed to load filter options:', error);
      }
    };

    loadFilterOptions();
  }, []);

  const handleSearchChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchText(e.target.value);
  }, []);

  const handleSearchSubmit = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    onFilterChange({ ...filter, searchText });
  }, [filter, searchText, onFilterChange]);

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

  const handleClearFilters = useCallback(() => {
    setSearchText('');
    setSelectedAssignees([]);
    setSelectedStates([]);
    onFilterChange({});
  }, [onFilterChange]);

  const handleExportSelected = useCallback(() => {
    if (selectedCount === 0) {
      alert('Please select work items to export');
      return;
    }
    onExport({ templateType: 'internal' });
  }, [selectedCount, onExport]);

  const handleExportAll = useCallback(() => {
    if (totalCount === 0) {
      alert('No work items to export');
      return;
    }
    if (totalCount > 50) {
      const confirmed = confirm(`This will export ${totalCount} work items. This may take a while. Continue?`);
      if (!confirmed) return;
    }
    onExport({ templateType: 'internal', exportAll: true });
  }, [totalCount, onExport]);

  const hasActiveFilters = searchText || selectedAssignees.length > 0 || selectedStates.length > 0;

  return (
    <div className="work-items-toolbar">
      <div className="toolbar-top">
        <div className="toolbar-left">
          <form onSubmit={handleSearchSubmit} className="search-form">
            <input
              type="text"
              placeholder="Search work items..."
              value={searchText}
              onChange={handleSearchChange}
              className="search-input"
              disabled={loading}
            />
            <button type="submit" disabled={loading} className="search-button">
              🔍
            </button>
          </form>
          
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
            onClick={handleExportSelected}
            disabled={loading || exporting || selectedCount === 0}
            className="toolbar-button export-button"
            title={`Export ${selectedCount} selected work item${selectedCount !== 1 ? 's' : ''} to PDF`}
          >
            📄 Export Selected ({selectedCount})
          </button>
          
          <button
            onClick={handleExportAll}
            disabled={loading || exporting || totalCount === 0}
            className="toolbar-button export-all-button"
            title={`Export all ${totalCount} work items to PDF`}
          >
            📄 Export All ({totalCount})
          </button>
        </div>
      </div>

      <div className="toolbar-filters">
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
      </div>
    </div>
  );
};
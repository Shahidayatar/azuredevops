import React, { useState, useCallback } from 'react';
import { WorkItemsFilter, ExportOptions } from '../types';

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

  const handleSearchChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchText(e.target.value);
  }, []);

  const handleSearchSubmit = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    onFilterChange({ ...filter, searchText });
  }, [filter, searchText, onFilterChange]);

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

  return (
    <div className="work-items-toolbar">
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
  );
};
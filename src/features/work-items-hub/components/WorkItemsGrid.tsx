import React, { useCallback, useState, useEffect } from 'react';
import { WorkItemReference, PaginationState } from '../types';

// Simple component to generate work item links
const WorkItemLink: React.FC<{ workItemId: number; children?: React.ReactNode }> = ({ workItemId, children }) => {
  const [workItemUrl, setWorkItemUrl] = useState(`#${workItemId}`);
  
  useEffect(() => {
    // Get the current project context to build the correct URL
    const getCurrentProjectContext = async () => {
      try {
        const { getCurrentProjectName, getOrganizationName } = await import('../../../common/api');
        const projectName = await getCurrentProjectName();
        const organizationName = await getOrganizationName();
        const encodedProjectName = encodeURIComponent(projectName);
        const url = `https://dev.azure.com/${organizationName}/${encodedProjectName}/_workitems/edit/${workItemId}/`;
        setWorkItemUrl(url);
      } catch (error) {
        console.error('Failed to get project context for URL:', error);
        // Fallback to a relative URL
        setWorkItemUrl(`/_workitems/edit/${workItemId}`);
      }
    };
    getCurrentProjectContext();
  }, [workItemId]);
  
  return (
    <a 
      href={workItemUrl}
      target="_blank" 
      rel="noopener noreferrer"
      className="work-item-link"
    >
      {children || workItemId}
    </a>
  );
};

interface WorkItemsGridProps {
  workItems: WorkItemReference[];
  selectedIds: Set<number>;
  loading: boolean;
  pagination: PaginationState;
  onSelectionChange: (selectedIds: Set<number>) => void;
  onPageChange: (newPage: number) => void;
}

export const WorkItemsGrid: React.FC<WorkItemsGridProps> = ({
  workItems,
  selectedIds,
  loading,
  pagination,
  onSelectionChange,
  onPageChange
}) => {
  
  // ALL HOOKS MUST BE AT THE TOP - before any conditional returns
  const handleSelectAll = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      const allIds = new Set(workItems.map(wi => wi.id));
      onSelectionChange(allIds);
    } else {
      onSelectionChange(new Set());
    }
  }, [workItems, onSelectionChange]);

  const handleItemSelect = useCallback((workItemId: number, checked: boolean) => {
    const newSelection = new Set(selectedIds);
    if (checked) {
      newSelection.add(workItemId);
    } else {
      newSelection.delete(workItemId);
    }
    onSelectionChange(newSelection);
  }, [selectedIds, onSelectionChange]);

  // Pagination handlers - MUST be defined before any conditional returns
  const handlePreviousPage = useCallback(() => {
    if (pagination.currentPage > 1) {
      onPageChange(pagination.currentPage - 1);
    }
  }, [pagination.currentPage, onPageChange]);

  const handleNextPage = useCallback(() => {
    if (pagination.currentPage < pagination.totalPages) {
      onPageChange(pagination.currentPage + 1);
    }
  }, [pagination.currentPage, pagination.totalPages, onPageChange]);

  const handlePageClick = useCallback((page: number) => {
    onPageChange(page);
  }, [onPageChange]);

  // Helper functions (not hooks, can be anywhere)
  const formatDate = (date: Date | undefined): string => {
    if (!date) return '';
    return date.toLocaleDateString();
  };

  const getWorkItemTypeIcon = (type: string): string => {
    switch (type.toLowerCase()) {
      case 'user story': return '📋';
      case 'bug': return '🐛';
      case 'task': return '✅';
      case 'epic': return '🎯';
      case 'feature': return '🚀';
      default: return '📝';
    }
  };

  const getStateColor = (state: string): string => {
    switch (state.toLowerCase()) {
      case 'new': 
      case 'to do': return '#0969da';
      case 'active':
      case 'doing': return '#fd7e14';
      case 'resolved': return '#6f42c1';
      case 'done':
      case 'closed': return '#1f883d';
      case 'removed': return '#dc3545';
      default: return '#6c757d';
    }
  };

  // Generate page numbers to display
  const getPageNumbers = (): number[] => {
    const { currentPage, totalPages } = pagination;
    const pages: number[] = [];
    
    if (totalPages <= 7) {
      // Show all pages if 7 or fewer
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      // Always show first page
      pages.push(1);
      
      if (currentPage > 3) {
        pages.push(-1); // Ellipsis marker
      }
      
      // Show current page and neighbors
      const start = Math.max(2, currentPage - 1);
      const end = Math.min(totalPages - 1, currentPage + 1);
      
      for (let i = start; i <= end; i++) {
        pages.push(i);
      }
      
      if (currentPage < totalPages - 2) {
        pages.push(-1); // Ellipsis marker
      }
      
      // Always show last page
      pages.push(totalPages);
    }
    
    return pages;
  };

  // NOW conditional returns are safe - all hooks are already called above
  if (loading) {
    return (
      <div className="grid-loading">
        <div className="loading-spinner">⏳ Loading work items...</div>
      </div>
    );
  }

  if (workItems.length === 0) {
    return (
      <div className="grid-empty">
        <div className="empty-message">
          <h3>No work items found</h3>
          <p>Try adjusting your search criteria or create new work items.</p>
        </div>
      </div>
    );
  }

  const isAllSelected = workItems.length > 0 && workItems.every(wi => selectedIds.has(wi.id));
  const isPartiallySelected = selectedIds.size > 0 && !isAllSelected;

  return (
    <div className="work-items-grid">
      <div className="grid-table-container">
        <table className="grid-table">
          <thead>
            <tr>
              <th className="select-column">
                <input
                  type="checkbox"
                  checked={isAllSelected}
                  ref={input => {
                    if (input) input.indeterminate = isPartiallySelected;
                  }}
                  onChange={handleSelectAll}
                  title={isAllSelected ? 'Deselect all' : 'Select all'}
                />
              </th>
              <th className="id-column">ID</th>
              <th className="type-column">Type</th>
              <th className="title-column">Title</th>
              <th className="state-column">State</th>
              <th className="assigned-column">Assigned To</th>
              <th className="date-column">Changed Date</th>
            </tr>
          </thead>
          <tbody>
            {workItems.map(workItem => (
              <tr 
                key={workItem.id}
                className={selectedIds.has(workItem.id) ? 'selected' : ''}
              >
                <td className="select-column">
                  <input
                    type="checkbox"
                    checked={selectedIds.has(workItem.id)}
                    onChange={(e) => handleItemSelect(workItem.id, e.target.checked)}
                  />
                </td>
                <td className="id-column">
                  <WorkItemLink workItemId={workItem.id} />
                </td>
                <td className="type-column">
                  <span className="work-item-type">
                    {getWorkItemTypeIcon(workItem.workItemType)} {workItem.workItemType}
                  </span>
                </td>
                <td className="title-column">
                  <WorkItemLink workItemId={workItem.id}>
                    <span className="work-item-title" title={workItem.title}>
                      {workItem.title}
                    </span>
                  </WorkItemLink>
                </td>
                <td className="state-column">
                  <span 
                    className="state-badge"
                    style={{ backgroundColor: getStateColor(workItem.state) }}
                  >
                    {workItem.state}
                  </span>
                </td>
                <td className="assigned-column">
                  {workItem.assignedTo || 'Unassigned'}
                </td>
                <td className="date-column">
                  {formatDate(workItem.changedDate)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination Controls */}
      {pagination.totalPages > 1 && (
        <div className="pagination-controls" style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '4px',
          padding: '6px 8px',

          marginBottom: '20px',
          background: 'white',
          borderTop: '1px solid #e1e4e8'
        }}>
          <button
            onClick={handlePreviousPage}
            disabled={pagination.currentPage === 1}
            className="pagination-button"
            title="Previous page"
            style={{
              padding: '2px 6px',
              background: '#f6f8fa',
              border: '1px solid #d0d7de',
              borderRadius: '3px',
              cursor: pagination.currentPage === 1 ? 'not-allowed' : 'pointer',
              fontSize: '11px',
              color: '#24292f',
              opacity: pagination.currentPage === 1 ? 0.5 : 1
            }}
          >
            ← Prev
          </button>

          <div className="page-numbers" style={{ display: 'flex', gap: '2px' }}>
            {getPageNumbers().map((page, index) => (
              page === -1 ? (
                <span key={`ellipsis-${index}`} className="pagination-ellipsis" style={{ padding: '2px 3px', color: '#57606a', fontSize: '11px' }}>...</span>
              ) : (
                <button
                  key={page}
                  onClick={() => handlePageClick(page)}
                  className={`pagination-number ${page === pagination.currentPage ? 'active' : ''}`}
                  disabled={page === pagination.currentPage}
                  style={{
                    padding: '2px 6px',
                    background: page === pagination.currentPage ? '#0969da' : '#f6f8fa',
                    border: `1px solid ${page === pagination.currentPage ? '#0969da' : '#d0d7de'}`,
                    borderRadius: '3px',
                    cursor: page === pagination.currentPage ? 'default' : 'pointer',
                    fontSize: '11px',
                    color: page === pagination.currentPage ? 'white' : '#24292f',
                    minWidth: '24px',
                    fontWeight: page === pagination.currentPage ? 600 : 400
                  }}
                >
                  {page}
                </button>
              )
            ))}
          </div>

          <button
            onClick={handleNextPage}
            disabled={pagination.currentPage === pagination.totalPages}
            className="pagination-button"
            title="Next page"
            style={{
              padding: '2px 6px',
              background: '#f6f8fa',
              border: '1px solid #d0d7de',
              borderRadius: '3px',
              cursor: pagination.currentPage === pagination.totalPages ? 'not-allowed' : 'pointer',
              fontSize: '11px',
              color: '#24292f',
              opacity: pagination.currentPage === pagination.totalPages ? 0.5 : 1
            }}
          >
            Next →
          </button>

          <div className="pagination-info" style={{
            marginLeft: '6px',
            paddingLeft: '6px',
            borderLeft: '1px solid #d0d7de',
            fontSize: '11px',
            fontWeight: 500,
            color: '#24292f'
          }}>
            Page {pagination.currentPage} of {pagination.totalPages}
          </div>
        </div>
      )}
    </div>
  );
};
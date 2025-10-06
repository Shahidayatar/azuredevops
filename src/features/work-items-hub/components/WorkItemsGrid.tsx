import React, { useCallback } from 'react';
import { WorkItemReference } from '../types';

interface WorkItemsGridProps {
  workItems: WorkItemReference[];
  selectedIds: Set<number>;
  loading: boolean;
  onSelectionChange: (selectedIds: Set<number>) => void;
}

export const WorkItemsGrid: React.FC<WorkItemsGridProps> = ({
  workItems,
  selectedIds,
  loading,
  onSelectionChange
}) => {
  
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
                <a 
                  href={`/${workItem.id}`} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="work-item-link"
                >
                  {workItem.id}
                </a>
              </td>
              <td className="type-column">
                <span className="work-item-type">
                  {getWorkItemTypeIcon(workItem.workItemType)} {workItem.workItemType}
                </span>
              </td>
              <td className="title-column">
                <span className="work-item-title" title={workItem.title}>
                  {workItem.title}
                </span>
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
  );
};
/**
 * Work Items Hub Types
 * Types for the custom work items hub with export functionality
 */

export interface WorkItemReference {
  id: number;
  title: string;
  workItemType: string;
  state: string;
  assignedTo?: string;
  createdBy?: string;
  iterationPath?: string;
  areaPath?: string;
  priority?: number;
  tags?: string[];
  createdDate?: Date;
  changedDate?: Date;
}

export interface WorkItemsFilter {
  searchText?: string;
  workItemTypes?: string[];
  states?: string[];
  assignedTo?: string[];
  iterationPath?: string;
  areaPath?: string;
}

export interface WorkItemsQuery {
  filter: WorkItemsFilter;
  sortBy?: string;
  sortDirection?: 'asc' | 'desc';
  pageSize?: number;
  skip?: number;
}

export interface WorkItemsResult {
  workItems: WorkItemReference[];
  totalCount: number;
  hasMore: boolean;
}

export interface ExportOptions {
  templateType: 'internal' | 'external';
  selectedIds?: number[];
  exportAll?: boolean;
  singlePdf?: boolean; // New option: true = combine into 1 PDF, false = separate PDFs
}

export interface ExportProgress {
  current: number;
  total: number;
  currentItem?: string;
  completed: boolean;
  cancelled: boolean;
}

export interface PaginationState {
  currentPage: number;
  pageSize: number;
  totalPages: number;
}

export interface HubState {
  loading: boolean;
  error?: string;
  workItems: WorkItemReference[];
  totalCount: number;
  selectedIds: Set<number>;
  filter: WorkItemsFilter;
  exporting: boolean;
  exportProgress?: ExportProgress;
  pagination: PaginationState;
}
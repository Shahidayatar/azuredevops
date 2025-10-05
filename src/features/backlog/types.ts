/**
 * Backlog Export Types and Interfaces
 * Types specific to backlog context operations and multi-export functionality
 */

export interface BacklogWorkItemReference {
  id: number;
  title: string;
  workItemType: string;
  state: string;
  assignedTo?: string;
  priority?: number;
}

export interface BacklogExportContext {
  selectedWorkItemId: number;
  selectedWorkItem: BacklogWorkItemReference;
  projectName: string;
  organizationName: string;
}

export interface MultiExportOptions {
  includeChildren: boolean;
  includeParent: boolean;
  maxDepth: number; // For future hierarchical export
  template: 'internal' | 'external' | 'custom';
}

export interface BacklogExportResult {
  success: boolean;
  workItemId: number;
  fileName: string;
  error?: string;
}
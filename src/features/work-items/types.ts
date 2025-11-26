/**
 * PDF Template Types and Interfaces
 * Defines the structure for different PDF export templates
 */

// Re-export SavedTemplate and LastTemplateSelection from storage service
export type { SavedTemplate, LastTemplateSelection } from './templateStorageService';

export enum PdfTemplateType {
  INTERNAL = 'internal',
  EXTERNAL = 'external', 
  CUSTOM = 'custom'
}

export interface WorkItemFieldData {
  [fieldName: string]: any;
}

export interface WorkItemLinks {
  parent?: Array<{ id: number; title: string; workItemType: string }>;
  children?: Array<{ id: number; title: string; workItemType: string }>;
  related?: Array<{ id: number; title: string; workItemType: string; linkType: string }>;
  testCases?: Array<{ id: number; title: string; workItemType: string }>;
}

export interface WorkItemAttachment {
  id: string;
  name: string;
  url: string;
  size?: number;
  comment?: string;
}

export interface WorkItemComment {
  id: number;
  text: string;
  createdBy: {
    displayName: string;
    uniqueName: string;
  };
  createdDate: Date;
  modifiedBy?: {
    displayName: string;
    uniqueName: string;
  };
  modifiedDate?: Date;
}

export interface ComprehensiveWorkItemData {
  // Basic fields
  id: number;
  title: string;
  state: string;
  workItemType: string;
  
  // Assignment and organization
  assignedTo?: string;
  createdBy?: string;
  iterationPath?: string;
  areaPath?: string;
  
  // Priority and categorization
  priority?: number;
  severity?: string;
  tags?: string[];
  
  // Content fields
  description?: string;
  acceptanceCriteria?: string;
  reproductionSteps?: string;
  
  // Metadata
  createdDate?: Date;
  changedDate?: Date;
  
  // Project context
  projectName: string;
  organizationName: string;
  
  // Extended data
  comments?: WorkItemComment[];
  links?: WorkItemLinks;
  attachments?: WorkItemAttachment[];
  customFields?: { [fieldName: string]: any };
  
  // Raw field data for custom template usage
  allFields?: WorkItemFieldData;
}

export interface PdfFieldConfig {
  fieldName: string;
  displayName: string;
  isRequired: boolean;
  order: number;
  section: 'header' | 'content' | 'metadata' | 'relations';
  renderType: 'text' | 'richText' | 'list' | 'date' | 'link' | 'custom';
}

export interface PdfTemplateConfig {
  type: PdfTemplateType;
  name: string;
  description: string;
  fields: PdfFieldConfig[];
  includeAttachments: boolean;
  includeComments: boolean;
  includeLinks: boolean;
}

export interface PdfGenerationOptions {
  template: PdfTemplateConfig;
  workItemData: ComprehensiveWorkItemData;
  filename?: string;
  selectedCustomFields?: string[]; // For custom template type
  
  // Advanced options for future use
  pageSettings?: {
    format: 'a4' | 'letter';
    orientation: 'portrait' | 'landscape';
    margins: { top: number; right: number; bottom: number; left: number };
  };
}

// Internal template field names constants
export const INTERNAL_TEMPLATE_FIELDS = {
  // Core fields
  TITLE: 'System.Title',
  WORK_ITEM_ID: 'System.Id',
  STATE: 'System.State',
  ASSIGNED_TO: 'System.AssignedTo',
  ITERATION_PATH: 'System.IterationPath',
  AREA_PATH: 'System.AreaPath',
  
  // Priority and categorization
  PRIORITY: 'Microsoft.VSTS.Common.Priority',
  TAGS: 'System.Tags',
  
  // Content
  DESCRIPTION: 'System.Description',
  ACCEPTANCE_CRITERIA: 'Microsoft.VSTS.Common.AcceptanceCriteria',
  REPRODUCTION_STEPS: 'Microsoft.VSTS.TCM.ReproSteps',
  
  // Metadata
  CREATED_BY: 'System.CreatedBy',
  CREATED_DATE: 'System.CreatedDate',
  CHANGED_BY: 'System.ChangedBy',
  CHANGED_DATE: 'System.ChangedDate',
  
  // Work item type
  WORK_ITEM_TYPE: 'System.WorkItemType'
} as const;

// External template will have fewer fields (to be defined later)
export const EXTERNAL_TEMPLATE_FIELDS = {
  TITLE: 'System.Title',
  WORK_ITEM_ID: 'System.Id',
  STATE: 'System.State',
  PRIORITY: 'Microsoft.VSTS.Common.Priority',
  DESCRIPTION: 'System.Description'
} as const;

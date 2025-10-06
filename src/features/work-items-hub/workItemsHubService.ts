import { WorkItemReference, WorkItemsFilter, WorkItemsQuery, WorkItemsResult } from './types';

/**
 * Work Items Hub Service
 * Service for fetching and managing work items in the custom hub
 */
export class WorkItemsHubService {
  
  /**
   * Fetch work items based on query parameters
   */
  static async getWorkItems(query: WorkItemsQuery): Promise<WorkItemsResult> {
    try {
      console.log('WorkItemsHubService: Starting getWorkItems with query:', query);
      
      // Get project context first
      const projectContext = await this.getCurrentProjectContext();
      console.log('WorkItemsHubService: Project context:', projectContext);
      
      // Import REST client dynamically
      const { getClient } = await import("azure-devops-extension-api");
      const { WorkItemTrackingRestClient } = await import("azure-devops-extension-api/WorkItemTracking");
      
      const client = getClient(WorkItemTrackingRestClient);
      
      // Build WIQL query based on filter
      const wiqlQuery = await this.buildWiqlQuery(query.filter, projectContext);
      console.log('WorkItemsHubService: Built WIQL query:', wiqlQuery);
      
      // Execute the query
      const queryResult = await client.queryByWiql({
        query: wiqlQuery
      });
      
      console.log('WorkItemsHubService: Query result:', queryResult);
      
      if (!queryResult.workItems || queryResult.workItems.length === 0) {
        console.log('WorkItemsHubService: No work items returned from query');
        return {
          workItems: [],
          totalCount: 0,
          hasMore: false
        };
      }
      
      // Extract work item IDs
      const workItemIds = queryResult.workItems.map(wi => wi.id).filter(id => id !== undefined) as number[];
      console.log('WorkItemsHubService: Found work item IDs:', workItemIds);
      
      // Apply pagination
      const skip = query.skip || 0;
      const pageSize = query.pageSize || 100;
      const paginatedIds = workItemIds.slice(skip, skip + pageSize);
      
      if (paginatedIds.length === 0) {
        console.log('WorkItemsHubService: No work items after pagination');
        return {
          workItems: [],
          totalCount: workItemIds.length,
          hasMore: false
        };
      }
      
      console.log('WorkItemsHubService: Fetching details for IDs:', paginatedIds);
      
      // Fetch detailed work item data (one by one to match existing pattern)
      const workItems = [];
      for (const workItemId of paginatedIds) {
        try {
          const workItem = await client.getWorkItem(workItemId, undefined, undefined, undefined, 1);
          if (workItem) {
            workItems.push(workItem);
          }
        } catch (error) {
          console.warn(`Failed to fetch work item ${workItemId}:`, error);
          // Continue with other work items
        }
      }
      
      // Transform to our format
      const transformedWorkItems = workItems.map(wi => this.transformWorkItem(wi));
      
      // Apply sorting if specified
      if (query.sortBy) {
        transformedWorkItems.sort((a, b) => {
          const aVal = this.getFieldValue(a, query.sortBy!);
          const bVal = this.getFieldValue(b, query.sortBy!);
          
          const comparison = this.compareValues(aVal, bVal);
          return query.sortDirection === 'desc' ? -comparison : comparison;
        });
      }
      
      return {
        workItems: transformedWorkItems,
        totalCount: workItemIds.length,
        hasMore: skip + pageSize < workItemIds.length
      };
      
    } catch (error) {
      console.error('Failed to fetch work items:', error);
      throw new Error(`Failed to load work items: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }
  
  /**
   * Get available work item types for the current project
   */
  static async getWorkItemTypes(): Promise<string[]> {
    try {
      const { getClient } = await import("azure-devops-extension-api");
      const { WorkItemTrackingRestClient } = await import("azure-devops-extension-api/WorkItemTracking");
      
      const client = getClient(WorkItemTrackingRestClient);
      const projectContext = await this.getCurrentProjectContext();
      
      const workItemTypes = await client.getWorkItemTypes(projectContext.projectName);
      
      return workItemTypes.map(wit => wit.name).filter(name => name !== undefined) as string[];
      
    } catch (error) {
      console.error('Failed to fetch work item types:', error);
      return ['User Story', 'Bug', 'Task', 'Epic', 'Feature']; // Fallback common types
    }
  }
  
  /**
   * Get available states for work items
   */
  static async getWorkItemStates(): Promise<string[]> {
    try {
      const { getClient } = await import("azure-devops-extension-api");
      const { WorkItemTrackingRestClient } = await import("azure-devops-extension-api/WorkItemTracking");
      
      const client = getClient(WorkItemTrackingRestClient);
      const projectContext = await this.getCurrentProjectContext();
      
      // Get work item types and their states
      const workItemTypes = await client.getWorkItemTypes(projectContext.projectName);
      const allStates = new Set<string>();
      
      for (const wit of workItemTypes) {
        if (wit.states) {
          wit.states.forEach(state => {
            if (state.name) allStates.add(state.name);
          });
        }
      }
      
      return Array.from(allStates).sort();
      
    } catch (error) {
      console.error('Failed to fetch work item states:', error);
      return ['New', 'Active', 'Resolved', 'Closed', 'Removed', 'Done', 'To Do', 'Doing'];
    }
  }


  
  /**
   * Build WIQL query from filter
   */
  private static async buildWiqlQuery(filter: WorkItemsFilter, projectContext: { projectName: string; organizationName: string }): Promise<string> {
    const conditions: string[] = [];
    
    console.log('BuildWiqlQuery: Filter received:', filter);
    
    // Base condition to get work items from current project using actual project name
    conditions.push(`[System.TeamProject] = '${projectContext.projectName}'`);
    
    // Search text condition (searches in title and description)
    if (filter.searchText && filter.searchText.trim()) {
      const searchText = filter.searchText.trim().replace(/'/g, "''"); // Escape single quotes
      conditions.push(`([System.Title] CONTAINS '${searchText}' OR [System.Description] CONTAINS '${searchText}')`);
    }
    
    // Work item types filter
    if (filter.workItemTypes && filter.workItemTypes.length > 0) {
      const typeConditions = filter.workItemTypes.map(type => `[System.WorkItemType] = '${type.replace(/'/g, "''")}'`);
      conditions.push(`(${typeConditions.join(' OR ')})`);
    }
    
    // States filter
    if (filter.states && filter.states.length > 0) {
      const stateConditions = filter.states.map(state => `[System.State] = '${state.replace(/'/g, "''")}'`);
      conditions.push(`(${stateConditions.join(' OR ')})`);
    }
    
    // Assigned to filter
    if (filter.assignedTo && filter.assignedTo.length > 0) {
      const assigneeConditions = filter.assignedTo.map(assignee => {
        if (assignee === '[Unassigned]') {
          return "[System.AssignedTo] = ''";
        } else {
          return `[System.AssignedTo] CONTAINS '${assignee.replace(/'/g, "''")}'`;
        }
      });
      conditions.push(`(${assigneeConditions.join(' OR ')})`);
    }
    
    // Build the complete WHERE clause
    const whereClause = conditions.join(' AND ');
    
    return `SELECT [System.Id] FROM WorkItems WHERE ${whereClause} ORDER BY [System.Id] DESC`;
  }
  
  /**
   * Transform work item from REST API to our format
   */
  private static transformWorkItem(workItem: any): WorkItemReference {
    const fields = workItem.fields || {};
    
    return {
      id: workItem.id,
      title: fields['System.Title'] || '',
      workItemType: fields['System.WorkItemType'] || '',
      state: fields['System.State'] || '',
      assignedTo: this.extractDisplayName(fields['System.AssignedTo']),
      createdBy: this.extractDisplayName(fields['System.CreatedBy']),
      iterationPath: fields['System.IterationPath'],
      areaPath: fields['System.AreaPath'],
      priority: fields['Microsoft.VSTS.Common.Priority'] ? Number(fields['Microsoft.VSTS.Common.Priority']) : undefined,
      tags: this.parseTags(fields['System.Tags']),
      createdDate: fields['System.CreatedDate'] ? new Date(fields['System.CreatedDate']) : undefined,
      changedDate: fields['System.ChangedDate'] ? new Date(fields['System.ChangedDate']) : undefined
    };
  }
  
  /**
   * Helper methods
   */
  private static extractDisplayName(userField: any): string | undefined {
    if (!userField) return undefined;
    if (typeof userField === 'string') return userField;
    if (userField.displayName) return userField.displayName;
    if (userField.name) return userField.name;
    return String(userField);
  }
  
  private static parseTags(tagsField: string | undefined): string[] | undefined {
    if (!tagsField) return undefined;
    return tagsField.split(';').map(tag => tag.trim()).filter(tag => tag.length > 0);
  }
  
  private static getFieldValue(workItem: WorkItemReference, fieldName: string): any {
    switch (fieldName) {
      case 'id': return workItem.id;
      case 'title': return workItem.title;
      case 'workItemType': return workItem.workItemType;
      case 'state': return workItem.state;
      case 'assignedTo': return workItem.assignedTo || '';
      case 'priority': return workItem.priority || 0;
      case 'createdDate': return workItem.createdDate;
      case 'changedDate': return workItem.changedDate;
      default: return '';
    }
  }
  
  private static compareValues(a: any, b: any): number {
    if (a === b) return 0;
    if (a === null || a === undefined) return -1;
    if (b === null || b === undefined) return 1;
    
    if (typeof a === 'string' && typeof b === 'string') {
      return a.localeCompare(b);
    }
    
    if (a instanceof Date && b instanceof Date) {
      return a.getTime() - b.getTime();
    }
    
    return a < b ? -1 : 1;
  }
  
  /**
   * Get available assignees for the current project
   */
  static async getAvailableAssignees(): Promise<string[]> {
    try {
      // Simple approach: get assignees from the current work items
      const result = await this.getWorkItems({ filter: {}, pageSize: 200 });
      
      const assigneeSet = new Set<string>();
      assigneeSet.add('Unassigned'); // Always include unassigned option
      
      result.workItems.forEach(workItem => {
        if (workItem.assignedTo) {
          assigneeSet.add(workItem.assignedTo);
        }
      });
      
      return Array.from(assigneeSet).sort();
      
    } catch (error) {
      console.error('Failed to fetch assignees:', error);
      return ['Unassigned']; // Fallback
    }
  }

  /**
   * Get available states for the current project
   */
  static async getAvailableStates(): Promise<string[]> {
    try {
      // Simple approach: get states from the current work items
      const result = await this.getWorkItems({ filter: {}, pageSize: 200 });
      
      const stateSet = new Set<string>();
      
      result.workItems.forEach(workItem => {
        if (workItem.state) {
          stateSet.add(workItem.state);
        }
      });
      
      return Array.from(stateSet).sort();
      
    } catch (error) {
      console.error('Failed to fetch states:', error);
      return ['New', 'Active', 'Resolved', 'Closed', 'Done', 'To Do']; // Fallback
    }
  }

  private static async getCurrentProjectContext(): Promise<{ projectName: string; organizationName: string }> {
    try {
      const { getCurrentProjectName, getOrganizationName } = await import('../../common/api');
      
      const projectName = await getCurrentProjectName();
      const organizationName = await getOrganizationName();
      
      return { projectName, organizationName };
      
    } catch (error) {
      console.error('Failed to get project context:', error);
      return {
        projectName: 'unknown',
        organizationName: 'unknown'
      };
    }
  }
}
import * as SDK from "azure-devops-extension-sdk";

/**
 * Interface for saved template configuration
 */
export interface SavedTemplate {
  id: string; // Unique identifier (timestamp-based)
  name: string; // User-provided name
  selectedFields: string[]; // Array of field names
  includeComments: boolean; // Whether to include comments/discussion
  includeLinks: boolean; // Whether to include related work items
  includeAttachments: boolean; // Whether to include attachments
  workItemType?: string; // Optional: work item type this template was created for
  createdDate: Date; // When the template was saved
  modifiedDate: Date; // When the template was last modified
}

/**
 * Interface for last selected template state
 */
export interface LastTemplateSelection {
  templateType: 'internal' | 'external' | 'custom'; // The template type that was selected
  customTemplateId?: string; // If custom template, the saved template ID
  customSelectedFields?: string[]; // If custom, the selected fields
  selectedCustomFields?: string[]; // If custom, the selected custom fields
  includeLinks?: boolean; // Additional options for custom template
  includeComments?: boolean;
  includeAttachments?: boolean;
}

/**
 * Service for managing saved PDF templates using Azure DevOps Extension Data Service
 */
export class TemplateStorageService {
  private static readonly STORAGE_KEY_PREFIX = "azuredevops-pdf-templates";
  private static readonly LAST_SELECTION_KEY_PREFIX = "azuredevops-pdf-last-selection";
  private dataManager: any = null;
  private currentUserId: string | null = null;

  /**
   * Get the current user's unique identifier
   */
  private async getCurrentUserId(): Promise<string> {
    if (this.currentUserId) {
      return this.currentUserId;
    }

    try {
      await SDK.ready();
      const userContext = SDK.getUser();
      // Use the user's unique ID (GUID) which is stable across sessions
      this.currentUserId = userContext.id;
      return this.currentUserId;
    } catch (error) {
      console.error("Error getting current user ID:", error);
      // Fallback to a default identifier if user context is not available
      throw new Error("Failed to get user context");
    }
  }

  /**
   * Get user-specific storage key
   */
  private async getUserStorageKey(): Promise<string> {
    const userId = await this.getCurrentUserId();
    return `${TemplateStorageService.STORAGE_KEY_PREFIX}_${userId}`;
  }

  /**
   * Get user-specific storage key for last template selection
   */
  private async getLastSelectionStorageKey(): Promise<string> {
    const userId = await this.getCurrentUserId();
    return `${TemplateStorageService.LAST_SELECTION_KEY_PREFIX}_${userId}`;
  }

  /**
   * Initialize the data manager (call this before using other methods)
   */
  private async getDataManager(): Promise<any> {
    if (!this.dataManager) {
      await SDK.ready();
      const accessToken = await SDK.getAccessToken();
      const extDataService = await SDK.getService<any>("ms.vss-features.extension-data-service");
      this.dataManager = await extDataService.getExtensionDataManager(SDK.getExtensionContext().id, accessToken);
      console.log("✅ Azure DevOps Extension Data Service initialized successfully");
    }
    return this.dataManager;
  }

  /**
   * Get all saved templates from Azure DevOps Extension Data Service
   */
  async getSavedTemplates(): Promise<SavedTemplate[]> {
    try {
      const dataManager = await this.getDataManager();
      const storageKey = await this.getUserStorageKey();
      const stored = await dataManager.getValue(storageKey);
      
      if (!stored || !Array.isArray(stored)) {
        return [];
      }

      // Convert date strings back to Date objects
      const templates = stored.map((template: any) => ({
        ...template,
        createdDate: new Date(template.createdDate),
        modifiedDate: new Date(template.modifiedDate)
      }));

      return templates;
    } catch (error) {
      console.error("Error loading templates:", error);
      return [];
    }
  }

  /**
   * Save a new template to Azure DevOps Extension Data Service
   */
  async saveTemplate(template: Omit<SavedTemplate, "id" | "createdDate" | "modifiedDate">): Promise<SavedTemplate> {
    try {
      const dataManager = await this.getDataManager();
      
      // Get existing templates
      const existingTemplates = await this.getSavedTemplates();
      
      // Check if template name already exists
      const nameExists = existingTemplates.some(
        t => t.name.toLowerCase() === template.name.toLowerCase()
      );
      if (nameExists) {
        throw new Error(`A template with the name "${template.name}" already exists`);
      }

      // Create new template with ID and timestamps
      const newTemplate: SavedTemplate = {
        ...template,
        id: `template_${Date.now()}`, // Unique ID based on timestamp
        createdDate: new Date(),
        modifiedDate: new Date(),
      };

      // Add to templates array
      const updatedTemplates = [...existingTemplates, newTemplate];

      // Save to Azure DevOps Extension Data Service with user-specific key
      const storageKey = await this.getUserStorageKey();
      await dataManager.setValue(
        storageKey,
        updatedTemplates
      );

      console.log("✅ Template saved to Azure DevOps Extension Data Service (user-specific, NOT localStorage)");
      return newTemplate;
    } catch (error: any) {
      console.error("Error saving template:", error);
      if (error.message?.includes("already exists")) {
        throw error; // Re-throw validation errors
      }
      throw new Error("Failed to save template");
    }
  }

  /**
   * Update an existing template in Azure DevOps Extension Data Service
   */
  async updateTemplate(templateId: string, updates: Partial<Omit<SavedTemplate, "id" | "createdDate">>): Promise<SavedTemplate> {
    try {
      const dataManager = await this.getDataManager();
      
      // Get existing templates
      const existingTemplates = await this.getSavedTemplates();
      
      // Find the template to update
      const templateIndex = existingTemplates.findIndex(t => t.id === templateId);
      if (templateIndex === -1) {
        throw new Error("Template not found");
      }

      // Check if new name conflicts with another template
      if (updates.name) {
        const nameExists = existingTemplates.some(
          t => t.id !== templateId && t.name.toLowerCase() === updates.name!.toLowerCase()
        );
        if (nameExists) {
          throw new Error(`A template with the name "${updates.name}" already exists`);
        }
      }

      // Update the template
      const updatedTemplate: SavedTemplate = {
        ...existingTemplates[templateIndex],
        ...updates,
        modifiedDate: new Date(),
      };

      existingTemplates[templateIndex] = updatedTemplate;

      // Save to Azure DevOps Extension Data Service with user-specific key
      const storageKey = await this.getUserStorageKey();
      await dataManager.setValue(
        storageKey,
        existingTemplates
      );

      return updatedTemplate;
    } catch (error: any) {
      console.error("Error updating template:", error);
      if (error.message?.includes("already exists") || error.message?.includes("not found")) {
        throw error; // Re-throw validation errors
      }
      throw new Error("Failed to update template");
    }
  }

  /**
   * Delete a saved template from Azure DevOps Extension Data Service
   */
  async deleteTemplate(templateId: string): Promise<void> {
    try {
      const dataManager = await this.getDataManager();
      
      // Get existing templates
      const existingTemplates = await this.getSavedTemplates();
      
      // Filter out the template to delete
      const updatedTemplates = existingTemplates.filter(t => t.id !== templateId);

      // Check if template was found
      if (updatedTemplates.length === existingTemplates.length) {
        throw new Error("Template not found");
      }

      // Save to Azure DevOps Extension Data Service with user-specific key
      const storageKey = await this.getUserStorageKey();
      await dataManager.setValue(
        storageKey,
        updatedTemplates
      );
    } catch (error: any) {
      console.error("Error deleting template:", error);
      if (error.message?.includes("not found")) {
        throw error; // Re-throw validation errors
      }
      throw new Error("Failed to delete template");
    }
  }

  /**
   * Get a specific template by ID
   */
  async getTemplate(templateId: string): Promise<SavedTemplate | null> {
    try {
      const templates = await this.getSavedTemplates();
      return templates.find(t => t.id === templateId) || null;
    } catch (error) {
      console.error("Error getting template:", error);
      throw new Error("Failed to get template");
    }
  }

  /**
   * Check if a template name already exists
   */
  async templateNameExists(name: string, excludeId?: string): Promise<boolean> {
    try {
      const templates = await this.getSavedTemplates();
      return templates.some(
        t => t.name.toLowerCase() === name.toLowerCase() && t.id !== excludeId
      );
    } catch (error) {
      console.error("Error checking template name:", error);
      return false;
    }
  }

  /**
   * Save the last selected template configuration
   */
  async saveLastTemplateSelection(selection: LastTemplateSelection): Promise<void> {
    try {
      const dataManager = await this.getDataManager();
      const storageKey = await this.getLastSelectionStorageKey();
      
      await dataManager.setValue(storageKey, selection);
      console.log("✅ Last template selection saved:", selection);
    } catch (error) {
      console.error("Error saving last template selection:", error);
      // Don't throw - this is a non-critical feature
    }
  }

  /**
   * Load the last selected template configuration
   */
  async getLastTemplateSelection(): Promise<LastTemplateSelection | null> {
    try {
      const dataManager = await this.getDataManager();
      const storageKey = await this.getLastSelectionStorageKey();
      
      const selection = await dataManager.getValue(storageKey);
      
      if (!selection) {
        return null;
      }
      
      console.log("✅ Last template selection loaded:", selection);
      return selection;
    } catch (error) {
      console.error("Error loading last template selection:", error);
      return null; // Return null on error - fallback to default
    }
  }
}

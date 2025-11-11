import React, { useState, useEffect } from 'react';
import { PdfTemplateType } from './types';
import { FieldConfigurationService } from './fieldConfigurationService';
import { getAvailableCustomFields, getWorkItemFields } from '../../common/api';
import { TelemetryAPI } from '../../telemetry';
import type { WorkItemField } from 'azure-devops-extension-api/WorkItemTracking';

interface TemplateSelectorProps {
  selectedTemplate: PdfTemplateType;
  onTemplateChange: (template: PdfTemplateType) => void;
  disabled?: boolean;
}

/**
 * Template Selector Component
 * Provides dropdown for selecting PDF template type (Internal/External/Custom)
 */
export const TemplateSelector: React.FC<TemplateSelectorProps> = ({
  selectedTemplate,
  onTemplateChange,
  disabled = false
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const availableTemplates = FieldConfigurationService.getAvailableTemplates();
  
  const selectedTemplateInfo = availableTemplates.find(t => t.value === selectedTemplate);

  const handleTemplateSelect = (templateType: PdfTemplateType) => {
    onTemplateChange(templateType);
    setIsExpanded(false);
  };

  return (
    <div style={{ marginBottom: '12px' }}>
      <label style={{ 
        display: 'block', 
        marginBottom: '4px', 
        fontSize: '12px', 
        fontWeight: '600',
        color: '#323130'
      }}>
        Choose Template:
      </label>
      
      <div style={{ position: 'relative', display: 'inline-block', minWidth: '200px' }}>
        <button
          onClick={() => !disabled && setIsExpanded(!isExpanded)}
          disabled={disabled}
          style={{
            width: '100%',
            padding: '6px 12px',
            border: '1px solid #8a8886',
            borderRadius: '2px',
            backgroundColor: disabled ? '#f3f2f1' : '#ffffff',
            color: disabled ? '#a19f9d' : '#323130',
            cursor: disabled ? 'not-allowed' : 'pointer',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '14px',
            minHeight: '32px'
          }}
        >
          <span>{selectedTemplateInfo?.label || 'Internal'}</span>
          <span style={{ 
            marginLeft: '8px',
            transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 0.2s ease'
          }}>
            ▼
          </span>
        </button>

        {isExpanded && !disabled && (
          <>
            {/* Backdrop to close dropdown when clicking outside */}
            <div 
              style={{
                position: 'fixed',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                zIndex: 999
              }}
              onClick={() => setIsExpanded(false)}
            />
            
            {/* Dropdown menu */}
            <div style={{
              position: 'absolute',
              top: '100%',
              left: 0,
              right: 0,
              backgroundColor: '#ffffff',
              border: '1px solid #8a8886',
              borderRadius: '2px',
              boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)',
              zIndex: 1000,
              maxHeight: '300px',
              overflowY: 'auto'
            }}>
              {availableTemplates.map((template) => (
                <div
                  key={template.value}
                  onClick={() => handleTemplateSelect(template.value)}
                  style={{
                    padding: '8px 12px',
                    cursor: 'pointer',
                    backgroundColor: template.value === selectedTemplate ? '#f3f2f1' : 'transparent',
                    borderBottom: '1px solid #edebe9'
                  }}
                  onMouseEnter={(e) => {
                    if (template.value !== selectedTemplate) {
                      e.currentTarget.style.backgroundColor = '#f8f8f8';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (template.value !== selectedTemplate) {
                      e.currentTarget.style.backgroundColor = 'transparent';
                    }
                  }}
                >
                  <div style={{ fontWeight: '600', marginBottom: '2px' }}>
                    {template.label}
                  </div>
                  <div style={{ 
                    fontSize: '12px', 
                    color: '#605e5c',
                    lineHeight: '1.3'
                  }}>
                    {template.description}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
      
      {/* Template description */}
      {selectedTemplateInfo && (
        <div style={{
          marginTop: '4px',
          fontSize: '12px',
          color: '#605e5c',
          fontStyle: 'italic'
        }}>
          {selectedTemplateInfo.description}
        </div>
      )}
    </div>
  );
};

interface CustomFieldSelectorProps {
  templateType: PdfTemplateType;
  selectedFields: string[];
  onFieldsChange: (fields: string[]) => void;
  selectedCustomFields?: string[];
  onCustomFieldsChange?: (fields: string[]) => void;
  includeLinks?: boolean;
  includeComments?: boolean;
  includeAttachments?: boolean;
  onIncludeLinksChange?: (include: boolean) => void;
  onIncludeCommentsChange?: (include: boolean) => void;
  onIncludeAttachmentsChange?: (include: boolean) => void;
}

/**
 * Custom Field Selector Component
 * Shows when Custom template is selected, allows user to choose fields
 */
export const CustomFieldSelector: React.FC<CustomFieldSelectorProps> = ({
  templateType,
  selectedFields,
  onFieldsChange,
  selectedCustomFields = [],
  onCustomFieldsChange,
  includeLinks = false,
  includeComments = false,
  includeAttachments = false,
  onIncludeLinksChange,
  onIncludeCommentsChange,
  onIncludeAttachmentsChange
}) => {
  const [availableCustomFields, setAvailableCustomFields] = useState<WorkItemField[]>([]);
  const [availableContentFields, setAvailableContentFields] = useState<WorkItemField[]>([]);
  const [isLoadingCustomFields, setIsLoadingCustomFields] = useState(false);
  const [currentWorkItemType, setCurrentWorkItemType] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  useEffect(() => {
    if (templateType === PdfTemplateType.CUSTOM) {
      loadAvailableCustomFields();
    }
  }, [templateType]);

  const loadAvailableCustomFields = async () => {
    try {
      setIsLoadingCustomFields(true);
      
      // First, get the current work item type
      const workItemTypeField = await getWorkItemFields(['System.WorkItemType']);
      const workItemType = workItemTypeField['System.WorkItemType'] as string;
      setCurrentWorkItemType(workItemType);
      
      // Get custom fields only for the current work item type
      const fields = await getAvailableCustomFields(workItemType);
      setAvailableCustomFields(fields);
      
      // Get dynamic content fields for this work item type (Description, Repro Steps, Impact Assessment, etc.)
      const { getWorkItemTypeFields } = await import('../../common/api');
      const allFields = await getWorkItemTypeFields(workItemType);
      
      // Filter to only include content fields (HTML/String types)
      // Exclude metadata, system tracking fields, and hardcoded Internal template fields
      const contentFields = allFields.filter(field => {
        const refName = field.referenceName;
        const fieldType = (field.type?.toString() || '').toLowerCase();
        
        // Skip metadata fields (already in Metadata section)
        const metadataFields = [
          'System.IterationPath', 'System.AreaPath', 'Microsoft.VSTS.Common.Priority',
          'System.Tags', 'System.CreatedBy', 'System.CreatedDate',
          'System.ChangedBy', 'System.ChangedDate', 'System.State', 
          'System.AssignedTo', 'System.Title', 'System.Id', 'System.WorkItemType'
        ];
        if (metadataFields.includes(refName)) {
          return false;
        }
        
        // Include System.Description if it exists
        if (refName === 'System.Description') {
          return true;
        }
        
        // Include Microsoft.VSTS.* content fields that are HTML content
        // These are work item type specific fields like ReproSteps, ImpactAssessment, AcceptanceCriteria, etc.
        if (refName.startsWith('Microsoft.VSTS.')) {
          // Skip fields that are clearly not content fields (numeric/date fields)
          const skipFields = [
            'Microsoft.VSTS.Common.Priority',
            'Microsoft.VSTS.Common.Severity',
            'Microsoft.VSTS.Common.StackRank',
            'Microsoft.VSTS.Common.BacklogPriority',
            'Microsoft.VSTS.Scheduling.StoryPoints',
            'Microsoft.VSTS.Scheduling.Effort',
            'Microsoft.VSTS.Scheduling.RemainingWork',
            'Microsoft.VSTS.Scheduling.CompletedWork',
            'Microsoft.VSTS.Scheduling.OriginalEstimate',
            'Microsoft.VSTS.Common.StateChangeDate',
            'Microsoft.VSTS.Common.ActivatedDate',
            'Microsoft.VSTS.Common.ResolvedDate',
            'Microsoft.VSTS.Common.ClosedDate',
            'Microsoft.VSTS.Common.ActivatedBy',
            'Microsoft.VSTS.Common.ResolvedBy',
            'Microsoft.VSTS.Common.ClosedBy'
          ];
          if (skipFields.includes(refName)) {
            return false;
          }
          
          // Include ALL remaining Microsoft.VSTS.* fields - they are likely content fields
          // This ensures we catch ReproSteps, ImpactAssessment, SystemInfo, Symptom, etc.
          return true;
        }
        
        return false;
      });
      
      setAvailableContentFields(contentFields);
    } catch (error) {
      console.error('Failed to load available custom fields:', error);
      setAvailableCustomFields([]);
      setAvailableContentFields([]);
    } finally {
      setIsLoadingCustomFields(false);
    }
  };

  if (templateType !== PdfTemplateType.CUSTOM) {
    return null;
  }

  const customConfig = FieldConfigurationService.getTemplateConfig(PdfTemplateType.CUSTOM);
  const fieldsBySection = FieldConfigurationService.getFieldsBySection(PdfTemplateType.CUSTOM);

  const handleFieldToggle = (fieldName: string, isRequired: boolean) => {
    if (isRequired) return; // Can't uncheck required fields
    
    const wasSelected = selectedFields.includes(fieldName);
    
    if (wasSelected) {
      onFieldsChange(selectedFields.filter(f => f !== fieldName));
      // Track field deselection
      TelemetryAPI.trackFeatureUsage('Custom Template Field', 'field-deselected', {
        fieldName: fieldName,
        fieldType: 'standard',
        action: 'remove'
      });
    } else {
      onFieldsChange([...selectedFields, fieldName]);
      // Track field selection
      TelemetryAPI.trackFeatureUsage('Custom Template Field', 'field-selected', {
        fieldName: fieldName,
        fieldType: 'standard',
        action: 'add'
      });
    }
  };

  const handleCustomFieldToggle = (fieldName: string) => {
    if (!onCustomFieldsChange) return;
    
    const wasSelected = selectedCustomFields.includes(fieldName);
    
    if (wasSelected) {
      onCustomFieldsChange(selectedCustomFields.filter(f => f !== fieldName));
      // Track custom field deselection
      TelemetryAPI.trackFeatureUsage('Custom Field Selection', 'custom-field-deselected', {
        fieldName: fieldName,
        fieldType: 'custom',
        action: 'remove',
        totalSelected: selectedCustomFields.length - 1
      });
    } else {
      onCustomFieldsChange([...selectedCustomFields, fieldName]);
      // Track custom field selection
      TelemetryAPI.trackFeatureUsage('Custom Field Selection', 'custom-field-selected', {
        fieldName: fieldName,
        fieldType: 'custom',
        action: 'add',
        totalSelected: selectedCustomFields.length + 1
      });
    }
  };

  return (
    <div style={{
      marginTop: '12px',
      padding: '12px',
      border: '1px solid #edebe9',
      borderRadius: '4px',
      backgroundColor: '#f8f8f8'
    }}>
      <div style={{
        fontSize: '14px',
        fontWeight: '600',
        marginBottom: '8px',
        color: '#323130'
      }}>
        Select Fields to Include:
      </div>

      {/* Search box for filtering fields */}
      <div style={{ marginBottom: '12px' }}>
        <input
          type="text"
          placeholder="Search fields..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          style={{
            width: '100%',
            padding: '6px 10px',
            fontSize: '13px',
            border: '1px solid #d1d1d1',
            borderRadius: '4px',
            outline: 'none',
            boxSizing: 'border-box'
          }}
          onFocus={(e) => {
            e.currentTarget.style.borderColor = '#0078d4';
          }}
          onBlur={(e) => {
            e.currentTarget.style.borderColor = '#d1d1d1';
          }}
        />
      </div>

      {Array.from(fieldsBySection.entries()).map(([sectionName, fields]) => {
        // Skip the Content section - we'll render dynamic content fields instead
        if (sectionName.toLowerCase() === 'content') {
          return null;
        }
        
        // Filter fields based on search query
        const filteredFields = fields.filter(field => 
          field.displayName.toLowerCase().includes(searchQuery.toLowerCase())
        );
        
        // Don't render the section if no fields match the search
        if (filteredFields.length === 0) {
          return null;
        }
        
        return (
          <div key={sectionName} style={{ marginBottom: '12px' }}>
            <div style={{
              fontSize: '12px',
              fontWeight: '600',
              marginBottom: '6px',
              color: '#605e5c',
              textTransform: 'capitalize'
            }}>
              {sectionName}
            </div>
            
            {filteredFields.map((field) => {
              const isChecked = selectedFields.includes(field.fieldName);
              const isRequired = field.isRequired;
              
              return (
                <label
                  key={field.fieldName}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    marginBottom: '4px',
                    cursor: isRequired ? 'not-allowed' : 'pointer',
                    opacity: isRequired ? 0.7 : 1
                  }}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => handleFieldToggle(field.fieldName, isRequired)}
                    disabled={isRequired}
                    style={{
                      marginRight: '8px',
                      cursor: isRequired ? 'not-allowed' : 'pointer'
                    }}
                  />
                  <span style={{
                    fontSize: '12px',
                    color: '#323130'
                  }}>
                    {field.displayName}
                    {isRequired && (
                      <span style={{ color: '#d13438', marginLeft: '4px' }}>*</span>
                    )}
                  </span>
                </label>
              );
            })}
          </div>
        );
      })}
      
      {/* Dynamic Content Fields Section (based on work item type) */}
      <div style={{ marginBottom: '12px' }}>
        <div style={{
          fontSize: '12px',
          fontWeight: '600',
          marginBottom: '6px',
          color: '#605e5c'
        }}>
          Content
        </div>
        
        {isLoadingCustomFields ? (
          <div style={{ 
            fontSize: '12px', 
            color: '#605e5c', 
            fontStyle: 'italic',
            padding: '8px 0'
          }}>
            Loading available fields...
          </div>
        ) : availableContentFields.length > 0 ? (
          (() => {
            // Filter content fields based on search query
            const filteredContentFields = availableContentFields.filter(field =>
              field.name.toLowerCase().includes(searchQuery.toLowerCase())
            );
            
            return filteredContentFields.length > 0 ? (
              filteredContentFields.map((field) => {
                const isChecked = selectedFields.includes(field.referenceName);
                
                return (
                  <label
                    key={field.referenceName}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      marginBottom: '4px',
                      cursor: 'pointer'
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => handleFieldToggle(field.referenceName, false)}
                      style={{
                        marginRight: '8px',
                        cursor: 'pointer'
                      }}
                    />
                    <span style={{
                      fontSize: '12px',
                      color: '#323130'
                    }}>
                      {field.name}
                    </span>
                  </label>
                );
              })
            ) : (
              <div style={{ 
                fontSize: '12px', 
                color: '#605e5c', 
                fontStyle: 'italic',
                padding: '4px 0'
              }}>
                No fields match your search
              </div>
            );
          })()
        ) : (
          <div style={{ 
            fontSize: '12px', 
            color: '#605e5c', 
            fontStyle: 'italic',
            padding: '4px 0'
          }}>
            No content fields available for {currentWorkItemType || 'this work item type'}
          </div>
        )}
      </div>

      {/* Custom Fields Section */}
      <div style={{
        borderTop: '1px solid #edebe9',
        paddingTop: '8px',
        marginTop: '8px'
      }}>
        <div style={{
          fontSize: '12px',
          fontWeight: '600',
          marginBottom: '6px',
          color: '#605e5c'
        }}>
          Custom Fields:
        </div>
        
        {isLoadingCustomFields ? (
          <div style={{ 
            fontSize: '12px', 
            color: '#605e5c', 
            fontStyle: 'italic',
            padding: '8px 0'
          }}>
            Loading available custom fields...
          </div>
        ) : availableCustomFields.length > 0 ? (
          (() => {
            // Filter custom fields based on search query
            const filteredCustomFields = availableCustomFields.filter(field =>
              field.name.toLowerCase().includes(searchQuery.toLowerCase())
            );
            
            return (
              <div style={{ maxHeight: '120px', overflowY: 'auto', marginBottom: '8px' }}>
                {filteredCustomFields.length > 0 ? (
                  filteredCustomFields.map((field) => {
                    const isChecked = selectedCustomFields.includes(field.referenceName);
                    
                    return (
                      <label
                        key={field.referenceName}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          marginBottom: '4px',
                          cursor: 'pointer'
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => handleCustomFieldToggle(field.referenceName)}
                          style={{
                            marginRight: '8px'
                          }}
                        />
                        <span style={{
                          fontSize: '12px',
                          color: '#323130'
                        }}>
                          {field.name}
                          {field.description && (
                            <span style={{ color: '#605e5c', marginLeft: '4px' }}>
                              ({field.type?.toString() || 'String'})
                            </span>
                          )}
                        </span>
                      </label>
                    );
                  })
                ) : (
                  <div style={{ 
                    fontSize: '12px', 
                    color: '#605e5c', 
                    fontStyle: 'italic',
                    padding: '4px 0'
                  }}>
                    No custom fields match your search
                  </div>
                )}
              </div>
            );
          })()
        ) : (
          <div style={{ 
            fontSize: '12px', 
            color: '#605e5c', 
            fontStyle: 'italic',
            padding: '8px 0'
          }}>
            No custom fields found for this work item type{currentWorkItemType && ` (${currentWorkItemType})`}.
          </div>
        )}
        
        {availableCustomFields.length > 0 && (
          <div style={{ 
            fontSize: '11px', 
            color: '#a19f9d', 
            fontStyle: 'italic'
          }}>
            Select which custom fields to include in your PDF{currentWorkItemType && ` for ${currentWorkItemType}`}.
          </div>
        )}
      </div>

      {/* Additional options for custom template */}
      <div style={{
        borderTop: '1px solid #edebe9',
        paddingTop: '8px',
        marginTop: '8px'
      }}>
        <div style={{
          fontSize: '12px',
          fontWeight: '600',
          marginBottom: '6px',
          color: '#605e5c'
        }}>
          Additional Options:
        </div>
        
        <label style={{ display: 'flex', alignItems: 'center', marginBottom: '4px', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={includeComments}
            onChange={(e) => onIncludeCommentsChange?.(e.target.checked)}
            style={{ marginRight: '8px' }}
          />
          <span style={{ fontSize: '12px', color: '#323130' }}>Include Discussion</span>
        </label>
        
        <label style={{ display: 'flex', alignItems: 'center', marginBottom: '4px', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={includeLinks}
            onChange={(e) => onIncludeLinksChange?.(e.target.checked)}
            style={{ marginRight: '8px' }}
          />
          <span style={{ fontSize: '12px', color: '#323130' }}>Include Links</span>
        </label>
        
        <label style={{ display: 'flex', alignItems: 'center', marginBottom: '4px', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={includeAttachments}
            onChange={(e) => onIncludeAttachmentsChange?.(e.target.checked)}
            style={{ marginRight: '8px' }}
          />
          <span style={{ fontSize: '12px', color: '#323130' }}>Include Attachments</span>
        </label>
      </div>
    </div>
  );
};

interface TemplateManagementProps {
  templateType: PdfTemplateType;
  selectedFields: string[];
  selectedCustomFields: string[];
  includeLinks: boolean;
  includeComments: boolean;
  includeAttachments: boolean;
  onLoadTemplate: (template: {
    selectedFields: string[];
    selectedCustomFields: string[];
    includeLinks: boolean;
    includeComments: boolean;
    includeAttachments: boolean;
  }) => void;
}

/**
 * Template Management Component
 * Allows users to save, load, and delete custom template configurations
 */
export const TemplateManagement: React.FC<TemplateManagementProps> = ({
  templateType,
  selectedFields,
  selectedCustomFields,
  includeLinks,
  includeComments,
  includeAttachments,
  onLoadTemplate
}) => {
  const [savedTemplates, setSavedTemplates] = useState<import('./templateStorageService').SavedTemplate[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState('');
  const [saveError, setSaveError] = useState('');
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState('');
  const [storageService, setStorageService] = useState<import('./templateStorageService').TemplateStorageService | null>(null);

  // Initialize storage service
  useEffect(() => {
    const { TemplateStorageService } = require('./templateStorageService');
    setStorageService(new TemplateStorageService());
  }, []);

  // Load saved templates on mount
  useEffect(() => {
    if (templateType === PdfTemplateType.CUSTOM && storageService) {
      loadSavedTemplates();
    }
  }, [templateType, storageService]);

  const loadSavedTemplates = async () => {
    if (!storageService) return;
    
    try {
      setIsLoading(true);
      const templates = await storageService.getSavedTemplates();
      setSavedTemplates(templates);
    } catch (error) {
      console.error('Failed to load saved templates:', error);
      showMessage('Failed to load saved templates', true);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveTemplate = async () => {
    if (!storageService) return;
    
    if (!newTemplateName.trim()) {
      setSaveError('Please enter a template name');
      return;
    }

    try {
      setIsLoading(true);
      setSaveError('');
      
      const newTemplate = await storageService.saveTemplate({
        name: newTemplateName.trim(),
        selectedFields: [...selectedFields],
        includeComments,
        includeLinks,
        includeAttachments
      });
      
      // Reload templates
      await loadSavedTemplates();
      
      // Close dialog and reset
      setShowSaveDialog(false);
      setNewTemplateName('');
      showMessage(`Template "${newTemplate.name}" saved successfully!`, false);
      
      // Track telemetry
      TelemetryAPI.trackFeatureUsage('Template Management', 'template-saved', {
        templateName: newTemplate.name,
        fieldCount: selectedFields.length,
        customFieldCount: selectedCustomFields.length,
        includeLinks,
        includeComments,
        includeAttachments
      });
    } catch (error: any) {
      console.error('Failed to save template:', error);
      setSaveError(error.message || 'Failed to save template');
    } finally {
      setIsLoading(false);
    }
  };

  const handleLoadTemplate = async (templateId: string) => {
    if (!storageService) return;
    
    try {
      const template = await storageService.getTemplate(templateId);
      if (!template) {
        showMessage('Template not found', true);
        return;
      }
      
      // Apply template settings
      onLoadTemplate({
        selectedFields: template.selectedFields,
        selectedCustomFields: [], // Custom fields are saved in selectedFields
        includeLinks: template.includeLinks,
        includeComments: template.includeComments,
        includeAttachments: template.includeAttachments
      });
      
      showMessage(`Template "${template.name}" loaded!`, false);
      
      // Track telemetry
      TelemetryAPI.trackFeatureUsage('Template Management', 'template-loaded', {
        templateId: template.id,
        templateName: template.name
      });
    } catch (error) {
      console.error('Failed to load template:', error);
      showMessage('Failed to load template', true);
    }
  };

  const handleDeleteTemplate = async (templateId: string, templateName: string) => {
    if (!storageService) return;
    
    try {
      setIsLoading(true);
      await storageService.deleteTemplate(templateId);
      await loadSavedTemplates();
      setDeleteConfirmId(null);
      showMessage(`Template "${templateName}" deleted`, false);
      
      // Track telemetry
      TelemetryAPI.trackFeatureUsage('Template Management', 'template-deleted', {
        templateId,
        templateName
      });
    } catch (error) {
      console.error('Failed to delete template:', error);
      showMessage('Failed to delete template', true);
    } finally {
      setIsLoading(false);
    }
  };

  const showMessage = (message: string, isError: boolean) => {
    if (isError) {
      setSaveError(message);
      setTimeout(() => setSaveError(''), 5000);
    } else {
      setSuccessMessage(message);
      setTimeout(() => setSuccessMessage(''), 5000);
    }
  };

  if (templateType !== PdfTemplateType.CUSTOM) {
    return null;
  }

  return (
    <div style={{
      marginTop: '12px',
      padding: '12px',
      border: '1px solid #edebe9',
      borderRadius: '4px',
      backgroundColor: '#faf9f8'
    }}>
      <div style={{
        fontSize: '14px',
        fontWeight: '600',
        marginBottom: '12px',
        color: '#323130'
      }}>
        📂 Template Management
      </div>

      {/* Success/Error Messages */}
      {successMessage && (
        <div style={{
          padding: '8px 12px',
          marginBottom: '12px',
          backgroundColor: '#dff6dd',
          border: '1px solid #107c10',
          borderRadius: '4px',
          fontSize: '12px',
          color: '#107c10'
        }}>
          ✓ {successMessage}
        </div>
      )}
      
      {saveError && (
        <div style={{
          padding: '8px 12px',
          marginBottom: '12px',
          backgroundColor: '#fde7e9',
          border: '1px solid #d13438',
          borderRadius: '4px',
          fontSize: '12px',
          color: '#d13438'
        }}>
          ✗ {saveError}
        </div>
      )}

      {/* Save Template Button */}
      <button
        onClick={() => setShowSaveDialog(true)}
        disabled={isLoading || selectedFields.length === 0}
        style={{
          width: '100%',
          padding: '8px 12px',
          marginBottom: '12px',
          backgroundColor: selectedFields.length === 0 ? '#f3f2f1' : '#0078d4',
          color: selectedFields.length === 0 ? '#a19f9d' : '#ffffff',
          border: 'none',
          borderRadius: '4px',
          fontSize: '13px',
          fontWeight: '600',
          cursor: selectedFields.length === 0 ? 'not-allowed' : 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '6px'
        }}
        onMouseEnter={(e) => {
          if (selectedFields.length > 0) {
            e.currentTarget.style.backgroundColor = '#106ebe';
          }
        }}
        onMouseLeave={(e) => {
          if (selectedFields.length > 0) {
            e.currentTarget.style.backgroundColor = '#0078d4';
          }
        }}
      >
        <span>💾</span>
        <span>Save Current Configuration</span>
      </button>

      {/* Save Dialog */}
      {showSaveDialog && (
        <div style={{
          marginBottom: '12px',
          padding: '12px',
          backgroundColor: '#ffffff',
          border: '1px solid #d1d1d1',
          borderRadius: '4px'
        }}>
          <div style={{
            fontSize: '13px',
            fontWeight: '600',
            marginBottom: '8px',
            color: '#323130'
          }}>
            Save Template
          </div>
          
          <input
            type="text"
            placeholder="Enter template name..."
            value={newTemplateName}
            onChange={(e) => {
              setNewTemplateName(e.target.value);
              setSaveError('');
            }}
            onKeyPress={(e) => {
              if (e.key === 'Enter') {
                handleSaveTemplate();
              }
            }}
            style={{
              width: '100%',
              padding: '6px 10px',
              fontSize: '13px',
              border: '1px solid #d1d1d1',
              borderRadius: '4px',
              marginBottom: '8px',
              boxSizing: 'border-box'
            }}
            autoFocus
          />
          
          <div style={{
            fontSize: '11px',
            color: '#605e5c',
            marginBottom: '8px'
          }}>
            Saving: {selectedFields.length} field(s), 
            {includeLinks && ' Links,'}
            {includeComments && ' Comments,'}
            {includeAttachments && ' Attachments'}
          </div>
          
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              onClick={handleSaveTemplate}
              disabled={isLoading || !newTemplateName.trim()}
              style={{
                flex: 1,
                padding: '6px 12px',
                backgroundColor: '#107c10',
                color: '#ffffff',
                border: 'none',
                borderRadius: '4px',
                fontSize: '12px',
                fontWeight: '600',
                cursor: isLoading || !newTemplateName.trim() ? 'not-allowed' : 'pointer',
                opacity: isLoading || !newTemplateName.trim() ? 0.6 : 1
              }}
            >
              {isLoading ? 'Saving...' : 'Save'}
            </button>
            
            <button
              onClick={() => {
                setShowSaveDialog(false);
                setNewTemplateName('');
                setSaveError('');
              }}
              disabled={isLoading}
              style={{
                flex: 1,
                padding: '6px 12px',
                backgroundColor: '#ffffff',
                color: '#323130',
                border: '1px solid #d1d1d1',
                borderRadius: '4px',
                fontSize: '12px',
                fontWeight: '600',
                cursor: 'pointer'
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Saved Templates List */}
      <div style={{
        fontSize: '12px',
        fontWeight: '600',
        marginBottom: '8px',
        color: '#605e5c'
      }}>
        Saved Templates ({savedTemplates.length}):
      </div>
      
      {isLoading && savedTemplates.length === 0 ? (
        <div style={{
          padding: '12px',
          textAlign: 'center',
          fontSize: '12px',
          color: '#605e5c',
          fontStyle: 'italic'
        }}>
          Loading templates...
        </div>
      ) : savedTemplates.length === 0 ? (
        <div style={{
          padding: '12px',
          textAlign: 'center',
          fontSize: '12px',
          color: '#605e5c',
          fontStyle: 'italic'
        }}>
          No saved templates. Save your current configuration to get started!
        </div>
      ) : (
        <div style={{
          maxHeight: '200px',
          overflowY: 'auto',
          border: '1px solid #edebe9',
          borderRadius: '4px',
          backgroundColor: '#ffffff'
        }}>
          {savedTemplates.map((template) => (
            <div
              key={template.id}
              style={{
                padding: '10px 12px',
                borderBottom: '1px solid #edebe9',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <div style={{ flex: 1 }}>
                <div style={{
                  fontSize: '13px',
                  fontWeight: '600',
                  color: '#323130',
                  marginBottom: '2px'
                }}>
                  {template.name}
                </div>
                <div style={{
                  fontSize: '11px',
                  color: '#605e5c'
                }}>
                  {template.selectedFields.length} fields • 
                  {new Date(template.createdDate).toLocaleDateString()}
                </div>
              </div>
              
              <div style={{ display: 'flex', gap: '6px' }}>
                {deleteConfirmId === template.id ? (
                  <>
                    <button
                      onClick={() => handleDeleteTemplate(template.id, template.name)}
                      disabled={isLoading}
                      style={{
                        padding: '4px 10px',
                        fontSize: '11px',
                        backgroundColor: '#d13438',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: '3px',
                        cursor: 'pointer',
                        fontWeight: '600'
                      }}
                      title="Confirm delete"
                    >
                      Confirm
                    </button>
                    <button
                      onClick={() => setDeleteConfirmId(null)}
                      disabled={isLoading}
                      style={{
                        padding: '4px 10px',
                        fontSize: '11px',
                        backgroundColor: '#ffffff',
                        color: '#323130',
                        border: '1px solid #d1d1d1',
                        borderRadius: '3px',
                        cursor: 'pointer'
                      }}
                      title="Cancel"
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      onClick={() => handleLoadTemplate(template.id)}
                      disabled={isLoading}
                      style={{
                        padding: '4px 10px',
                        fontSize: '11px',
                        backgroundColor: '#0078d4',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: '3px',
                        cursor: 'pointer',
                        fontWeight: '600'
                      }}
                      title="Load this template"
                    >
                      Load
                    </button>
                    <button
                      onClick={() => setDeleteConfirmId(template.id)}
                      disabled={isLoading}
                      style={{
                        padding: '4px 10px',
                        fontSize: '11px',
                        backgroundColor: '#ffffff',
                        color: '#d13438',
                        border: '1px solid #d13438',
                        borderRadius: '3px',
                        cursor: 'pointer',
                        fontWeight: '600'
                      }}
                      title="Delete this template"
                    >
                      Delete
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

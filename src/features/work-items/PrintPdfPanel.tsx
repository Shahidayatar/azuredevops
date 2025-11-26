import React, { useState, useEffect } from "react";
import { PdfTemplateType } from "./types";
import { FieldConfigurationService } from "./fieldConfigurationService";
import { WorkItemService } from "./services";
import { PdfGenerationService } from "./pdfGenerationService";
import { TemplateSelector, CustomFieldSelector, TemplateManagement } from "./TemplateSelector";
import { TelemetryAPI, QuickTelemetry } from "../../telemetry";
import { TemplateStorageService } from "./templateStorageService";

export const PrintPdfPanel: React.FC = () => {
  const [selectedTemplate, setSelectedTemplate] = useState<PdfTemplateType>(PdfTemplateType.INTERNAL);
  const [customSelectedFields, setCustomSelectedFields] = useState<string[]>([]);
  const [selectedCustomFields, setSelectedCustomFields] = useState<string[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isLoadingLastSelection, setIsLoadingLastSelection] = useState(true);
  
  // State for custom template additional options
  const [includeLinks, setIncludeLinks] = useState(false);
  const [includeComments, setIncludeComments] = useState(false);
  const [includeAttachments, setIncludeAttachments] = useState(false);
  
  // Template storage service instance
  const [storageService] = useState(() => new TemplateStorageService());

  // Load last selected template on component mount
  useEffect(() => {
    const loadLastSelection = async () => {
      try {
        const lastSelection = await storageService.getLastTemplateSelection();
        
        if (lastSelection) {
          console.log("Restoring last template selection:", lastSelection);
          
          // Restore template type
          setSelectedTemplate(lastSelection.templateType as PdfTemplateType);
          
          // Restore custom template configuration if applicable
          if (lastSelection.templateType === 'custom') {
            if (lastSelection.customSelectedFields) {
              setCustomSelectedFields(lastSelection.customSelectedFields);
            }
            if (lastSelection.selectedCustomFields) {
              setSelectedCustomFields(lastSelection.selectedCustomFields);
            }
            if (lastSelection.includeLinks !== undefined) {
              setIncludeLinks(lastSelection.includeLinks);
            }
            if (lastSelection.includeComments !== undefined) {
              setIncludeComments(lastSelection.includeComments);
            }
            if (lastSelection.includeAttachments !== undefined) {
              setIncludeAttachments(lastSelection.includeAttachments);
            }
          }
        }
      } catch (error) {
        console.error("Error loading last template selection:", error);
        // Continue with defaults if loading fails
      } finally {
        setIsLoadingLastSelection(false);
      }
    };
    
    loadLastSelection();
  }, [storageService]);

  // Save template selection whenever it changes (after state updates)
  useEffect(() => {
    // Don't save during initial load
    if (isLoadingLastSelection) return;
    
    const saveSelection = async () => {
      try {
        await storageService.saveLastTemplateSelection({
          templateType: selectedTemplate as any,
          customSelectedFields: selectedTemplate === PdfTemplateType.CUSTOM ? customSelectedFields : undefined,
          selectedCustomFields: selectedTemplate === PdfTemplateType.CUSTOM ? selectedCustomFields : undefined,
          includeLinks: selectedTemplate === PdfTemplateType.CUSTOM ? includeLinks : undefined,
          includeComments: selectedTemplate === PdfTemplateType.CUSTOM ? includeComments : undefined,
          includeAttachments: selectedTemplate === PdfTemplateType.CUSTOM ? includeAttachments : undefined
        });
        console.log("💾 Saved template selection:", {
          templateType: selectedTemplate,
          customSelectedFieldsCount: customSelectedFields.length,
          selectedCustomFieldsCount: selectedCustomFields.length
        });
      } catch (error) {
        console.error("Error saving template selection:", error);
      }
    };
    
    saveSelection();
  }, [selectedTemplate, customSelectedFields, selectedCustomFields, includeLinks, includeComments, includeAttachments, isLoadingLastSelection, storageService]);

  const handlePrint = async () => {
    const startTime = Date.now();
    
    try {
      setIsGenerating(true);
      
      // Track panel usage
      QuickTelemetry.panelOpened();
      
      // Get template configuration FIRST
      let templateConfig = FieldConfigurationService.getTemplateConfig(selectedTemplate);
      
      // For custom template, override the additional options based on user selection
      if (selectedTemplate === PdfTemplateType.CUSTOM) {
        templateConfig = {
          ...templateConfig,
          includeLinks: includeLinks,
          includeComments: includeComments,
          includeAttachments: includeAttachments
        };
        
        // Filter fields based on user selection
        if (customSelectedFields.length > 0) {
          templateConfig = {
            ...templateConfig,
            fields: templateConfig.fields.filter(field => 
              field.isRequired || customSelectedFields.includes(field.fieldName)
            )
          };
        }
      }
      
      // Get work item data based on the UPDATED template configuration
      // This ensures that links and attachments are fetched when the user checks those options
      const workItemData = await WorkItemService.getWorkItemData(selectedTemplate, templateConfig);
      
      // Generate and download the PDF
      await PdfGenerationService.generatePdf({
        template: templateConfig,
        workItemData,
        selectedCustomFields: selectedTemplate === PdfTemplateType.CUSTOM ? selectedCustomFields : undefined,
        pageSettings: {
          format: 'a4',
          orientation: 'portrait',
          margins: { top: 20, right: 20, bottom: 20, left: 20 }
        }
      });
      
      const generationTime = Date.now() - startTime;
      
      // Track successful PDF generation
      TelemetryAPI.trackPdfGeneration({
        templateType: selectedTemplate as any,
        workItemType: workItemData.workItemType || 'Unknown',
        workItemId: workItemData.id,
        exportMethod: 'panel',
        exportType: 'single',
        includeComments: templateConfig.includeComments || false,
        includeAttachments: templateConfig.includeAttachments || false,
        includeLinks: templateConfig.includeLinks || false,
        selectedCustomFields: selectedTemplate === PdfTemplateType.CUSTOM ? selectedCustomFields : undefined,
        generationTimeMs: generationTime,
        estimatedFileSizeKB: Math.round(JSON.stringify(workItemData).length / 1024),
        projectName: workItemData.projectName,
        organizationName: workItemData.organizationName,
        success: true
      });
      
    } catch (error) {
      const generationTime = Date.now() - startTime;
      
      console.error('Failed to generate PDF:', error);
      
      // Track failed PDF generation
      TelemetryAPI.trackPdfGeneration({
        templateType: selectedTemplate as any,
        workItemType: 'Unknown',
        workItemId: 0,
        exportMethod: 'panel',
        exportType: 'single',
        includeComments: false,
        includeAttachments: false,
        includeLinks: false,
        selectedCustomFields: selectedTemplate === PdfTemplateType.CUSTOM ? selectedCustomFields : undefined,
        generationTimeMs: generationTime,
        projectName: 'Unknown',
        organizationName: 'Unknown',
        success: false,
        errorType: 'pdf-generation-error',
        errorMessage: (error as Error).message
      });
      
      // Track the error
      TelemetryAPI.trackError('pdf-generation-error', (error as Error).message, {
        operationName: 'generatePdf',
        templateType: selectedTemplate
      });
      
      alert('Failed to generate PDF. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleTemplateChange = async (template: PdfTemplateType) => {
    setSelectedTemplate(template);
    
    // Track template selection
    QuickTelemetry.templateSelected(template);
    
    // Initialize custom field selection with required fields ONLY if switching FROM non-custom to custom
    // and we don't already have selections loaded
    if (template === PdfTemplateType.CUSTOM && selectedTemplate !== PdfTemplateType.CUSTOM) {
      // Check if we have saved selections to load
      try {
        const lastSelection = await storageService.getLastTemplateSelection();
        
        if (lastSelection && lastSelection.templateType === 'custom') {
          // Use saved selections
          if (lastSelection.customSelectedFields && lastSelection.customSelectedFields.length > 0) {
            setCustomSelectedFields(lastSelection.customSelectedFields);
          } else {
            // No saved selections, use required fields as default
            const requiredFields = FieldConfigurationService.getRequiredFieldNames(template);
            setCustomSelectedFields(requiredFields);
          }
          
          setSelectedCustomFields(lastSelection.selectedCustomFields || []);
          setIncludeLinks(lastSelection.includeLinks || false);
          setIncludeComments(lastSelection.includeComments || false);
          setIncludeAttachments(lastSelection.includeAttachments || false);
        } else {
          // No saved custom template, initialize with defaults
          const requiredFields = FieldConfigurationService.getRequiredFieldNames(template);
          setCustomSelectedFields(requiredFields);
          setSelectedCustomFields([]);
          setIncludeLinks(false);
          setIncludeComments(false);
          setIncludeAttachments(false);
        }
      } catch (error) {
        console.error("Error loading saved custom template:", error);
        // Fallback to required fields
        const requiredFields = FieldConfigurationService.getRequiredFieldNames(template);
        setCustomSelectedFields(requiredFields);
        setSelectedCustomFields([]);
        setIncludeLinks(false);
        setIncludeComments(false);
        setIncludeAttachments(false);
      }
    }
  };

  if (isLoadingLastSelection) {
    return (
      <div className="pdf-panel-container" style={{ 
        padding: '20px',
        fontFamily: 'Segoe UI, sans-serif',
        minHeight: '500px',
        width: '100%',
        maxWidth: '100%',
        boxSizing: 'border-box',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center'
      }}>
        <div style={{ textAlign: 'center', color: '#605e5c' }}>
          <div style={{ marginBottom: '12px', fontSize: '14px' }}>Loading template preferences...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="pdf-panel-container" style={{ 
      padding: '20px',
      fontFamily: 'Segoe UI, sans-serif',
      minHeight: '500px',
      width: '100%',
      maxWidth: '100%',
      boxSizing: 'border-box',
      display: 'flex',
      flexDirection: 'column'
    }}>
      <TemplateSelector
        selectedTemplate={selectedTemplate}
        onTemplateChange={handleTemplateChange}
        disabled={isGenerating}
      />

      <CustomFieldSelector
        templateType={selectedTemplate}
        selectedFields={customSelectedFields}
        onFieldsChange={setCustomSelectedFields}
        selectedCustomFields={selectedCustomFields}
        onCustomFieldsChange={setSelectedCustomFields}
        includeLinks={includeLinks}
        includeComments={includeComments}
        includeAttachments={includeAttachments}
        onIncludeLinksChange={setIncludeLinks}
        onIncludeCommentsChange={setIncludeComments}
        onIncludeAttachmentsChange={setIncludeAttachments}
      />

      <TemplateManagement
        templateType={selectedTemplate}
        selectedFields={customSelectedFields}
        selectedCustomFields={selectedCustomFields}
        includeLinks={includeLinks}
        includeComments={includeComments}
        includeAttachments={includeAttachments}
        onLoadTemplate={(template) => {
          // Apply loaded template configuration
          setCustomSelectedFields(template.selectedFields);
          setSelectedCustomFields(template.selectedCustomFields);
          setIncludeLinks(template.includeLinks);
          setIncludeComments(template.includeComments);
          setIncludeAttachments(template.includeAttachments);
        }}
      />

      <div style={{ 
        marginTop: '20px',
        paddingTop: '16px',
        borderTop: '1px solid #edebe9'
      }}>
        <button
          className="pdf-export-button"
          onClick={() => {
            // Track button click
            TelemetryAPI.trackFeatureUsage('PDF Export Button', 'clicked', {
              templateType: selectedTemplate,
              isGenerating: isGenerating.toString(),
              customFieldsSelected: selectedCustomFields.length
            });
            handlePrint();
          }}
          disabled={isGenerating}
          style={{
            backgroundColor: isGenerating ? '#a19f9d' : '#0078d4',
            color: '#ffffff',
            padding: '12px 24px',
            border: 'none',
            borderRadius: '4px',
            cursor: isGenerating ? 'not-allowed' : 'pointer',
            fontSize: '15px',
            fontWeight: '600',
            minWidth: '140px',
            width: '100%',
            maxWidth: '300px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'background-color 0.2s ease'
          }}
          onMouseEnter={(e) => {
            if (!isGenerating) {
              e.currentTarget.style.backgroundColor = '#106ebe';
            }
          }}
          onMouseLeave={(e) => {
            if (!isGenerating) {
              e.currentTarget.style.backgroundColor = '#0078d4';
            }
          }}
        >
          {isGenerating ? (
            <>
              <span style={{ 
                marginRight: '8px',
                animation: 'spin 1s linear infinite'
              }}>⟳</span>
              Generating...
            </>
          ) : (
            'Export to PDF'
          )}
        </button>
      </div>

      {/* Template preview/info section */}
      {selectedTemplate && (
        <div className="pdf-template-preview" style={{
          marginTop: '20px',
          padding: '16px',
          backgroundColor: '#f8f8f8',
          borderRadius: '6px',
          border: '1px solid #edebe9',
          flex: 1,
          minHeight: '120px'
        }}>
          <div style={{
            fontSize: '14px',
            fontWeight: '600',
            marginBottom: '8px',
            color: '#323130'
          }}>
            {selectedTemplate.charAt(0).toUpperCase() + selectedTemplate.slice(1)} Template Details:
          </div>
          <div style={{
            fontSize: '13px',
            color: '#605e5c',
            lineHeight: '1.5'
          }}>
            {selectedTemplate === PdfTemplateType.INTERNAL && (
              <>This template includes all work item details: title, state, assignment, priority, description, acceptance criteria, custom fields, comments, links, and attachments </>
            )}
            {selectedTemplate === PdfTemplateType.EXTERNAL && (
              <>This template includes essential information: title, state, priority, description, and all custom fields</>
            )}
            {selectedTemplate === PdfTemplateType.CUSTOM && (
              <>This template includes only the fields and custom fields you select above - customize exactly what information to include in your PDF export.</>
            )}
          </div>
        </div>
      )}

      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        
        @media (max-width: 768px) {
          .pdf-panel-container {
            padding: 16px !important;
          }
          
          .pdf-panel-header h3 {
            font-size: 16px !important;
          }
          
          .pdf-panel-header p {
            font-size: 12px !important;
          }
          
          .pdf-export-button {
            width: 100% !important;
            max-width: none !important;
          }
          
          .pdf-template-preview {
            padding: 12px !important;
          }
        }
        
        @media (min-width: 1200px) {
          .pdf-panel-container {
            padding: 24px !important;
          }
          
          .pdf-export-button {
            max-width: 250px !important;
          }
        }
      `}</style>
    </div>
  );
};

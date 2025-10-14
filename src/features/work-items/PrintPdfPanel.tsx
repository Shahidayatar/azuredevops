import React, { useState } from "react";
import { PdfTemplateType } from "./types";
import { FieldConfigurationService } from "./fieldConfigurationService";
import { WorkItemService } from "./services";
import { PdfGenerationService } from "./pdfGenerationService";
import { TemplateSelector, CustomFieldSelector } from "./TemplateSelector";
import { TelemetryAPI, QuickTelemetry } from "../../telemetry";

export const PrintPdfPanel: React.FC = () => {
  const [selectedTemplate, setSelectedTemplate] = useState<PdfTemplateType>(PdfTemplateType.INTERNAL);
  const [customSelectedFields, setCustomSelectedFields] = useState<string[]>([]);
  const [selectedCustomFields, setSelectedCustomFields] = useState<string[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);

  const handlePrint = async () => {
    const startTime = Date.now();
    
    try {
      setIsGenerating(true);
      
      // Track panel usage
      QuickTelemetry.panelOpened();
      
      // Get work item data based on selected template
      const workItemData = await WorkItemService.getWorkItemData(selectedTemplate);
      
      // Get template configuration
      let templateConfig = FieldConfigurationService.getTemplateConfig(selectedTemplate);
      
      // For custom template, filter fields based on user selection
      if (selectedTemplate === PdfTemplateType.CUSTOM && customSelectedFields.length > 0) {
        templateConfig = {
          ...templateConfig,
          fields: templateConfig.fields.filter(field => 
            field.isRequired || customSelectedFields.includes(field.fieldName)
          )
        };
      }
      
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
      
      console.log(`[PDF Extension] Successfully generated PDF in ${generationTime}ms`);
      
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

  const handleTemplateChange = (template: PdfTemplateType) => {
    setSelectedTemplate(template);
    
    // Track template selection
    QuickTelemetry.templateSelected(template);
    
    // Initialize custom field selection with required fields
    if (template === PdfTemplateType.CUSTOM) {
      const requiredFields = FieldConfigurationService.getRequiredFieldNames(template);
      setCustomSelectedFields(requiredFields);
      setSelectedCustomFields([]); // Reset custom fields selection
    }
  };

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
      <div className="pdf-panel-header" style={{
        marginBottom: '20px',
        paddingBottom: '16px',
        borderBottom: '1px solid #edebe9'
      }}>
        <h3 style={{
          margin: '0 0 10px 0',
          fontSize: '18px',
          fontWeight: '600',
          color: '#323130'
        }}>
          Export to PDF
        </h3>
        <p style={{
          margin: 0,
          fontSize: '14px',
          color: '#605e5c',
          lineHeight: '1.4'
        }}>
          Choose a template and export this work item as a PDF document.
        </p>
      </div>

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
            'Export Maris and shahid'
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
            {selectedTemplate.charAt(0).toUpperCase() + selectedTemplate.slice(1)} Template Preview:
          </div>
          <div style={{
            fontSize: '13px',
            color: '#605e5c',
            lineHeight: '1.5'
          }}>
            {selectedTemplate === PdfTemplateType.INTERNAL && (
              <>This template includes all work item details: title, state, assignment, priority, description, acceptance criteria, custom fields, comments, links, and attachments - ideal for internal documentation and comprehensive reviews.</>
            )}
            {selectedTemplate === PdfTemplateType.EXTERNAL && (
              <>This template includes essential information: title, state, priority, description, and all custom fields - perfect for sharing with external stakeholders while keeping sensitive internal details private.</>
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

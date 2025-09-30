import React, { useState } from "react";
import { PdfTemplateType } from "./types";
import { FieldConfigurationService } from "./fieldConfigurationService";
import { WorkItemService } from "./services";
import { PdfGenerationService } from "./pdfGenerationService";
import { TemplateSelector, CustomFieldSelector } from "./TemplateSelector";

export const PrintPdfPanel: React.FC = () => {
  const [selectedTemplate, setSelectedTemplate] = useState<PdfTemplateType>(PdfTemplateType.INTERNAL);
  const [customSelectedFields, setCustomSelectedFields] = useState<string[]>([]);
  const [selectedCustomFields, setSelectedCustomFields] = useState<string[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);

  const handlePrint = async () => {
    try {
      setIsGenerating(true);
      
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
      
    } catch (error) {
      console.error('Failed to generate PDF:', error);
      alert('Failed to generate PDF. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleTemplateChange = (template: PdfTemplateType) => {
    setSelectedTemplate(template);
    
    // Initialize custom field selection with required fields
    if (template === PdfTemplateType.CUSTOM) {
      const requiredFields = FieldConfigurationService.getRequiredFieldNames(template);
      setCustomSelectedFields(requiredFields);
      setSelectedCustomFields([]); // Reset custom fields selection
    }
  };

  return (
    <div style={{ 
      padding: '16px',
      fontFamily: 'Segoe UI, sans-serif'
    }}>
      <div style={{
        marginBottom: '16px',
        paddingBottom: '12px',
        borderBottom: '1px solid #edebe9'
      }}>
        <h3 style={{
          margin: '0 0 8px 0',
          fontSize: '16px',
          fontWeight: '600',
          color: '#323130'
        }}>
          Export to PDF
        </h3>
        <p style={{
          margin: 0,
          fontSize: '12px',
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
        marginTop: '16px',
        paddingTop: '12px',
        borderTop: '1px solid #edebe9'
      }}>
        <button
          onClick={handlePrint}
          disabled={isGenerating}
          style={{
            backgroundColor: isGenerating ? '#a19f9d' : '#0078d4',
            color: '#ffffff',
            padding: '10px 20px',
            border: 'none',
            borderRadius: '2px',
            cursor: isGenerating ? 'not-allowed' : 'pointer',
            fontSize: '14px',
            fontWeight: '600',
            minWidth: '120px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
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
            'Export PDF'
          )}
        </button>
      </div>

      {/* Template preview/info section */}
      {selectedTemplate && (
        <div style={{
          marginTop: '16px',
          padding: '12px',
          backgroundColor: '#f8f8f8',
          borderRadius: '4px',
          border: '1px solid #edebe9'
        }}>
          <div style={{
            fontSize: '12px',
            fontWeight: '600',
            marginBottom: '6px',
            color: '#323130'
          }}>
            {selectedTemplate.charAt(0).toUpperCase() + selectedTemplate.slice(1)} Template Preview:
          </div>
          <div style={{
            fontSize: '11px',
            color: '#605e5c',
            lineHeight: '1.4'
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
      `}</style>
    </div>
  );
};

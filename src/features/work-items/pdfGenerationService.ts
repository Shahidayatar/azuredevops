import { jsPDF } from "jspdf";
import { 
  ComprehensiveWorkItemData, 
  PdfGenerationOptions, 
  PdfTemplateConfig, 
  PdfFieldConfig,
  PdfTemplateType,
  WorkItemLinks
} from './types';
import { generatePdfFilename } from '../../common/utils';

// Keep all the existing helper types and functions from the original file
type ImageDims = { width: number; height: number };

interface TextStyle {
  fontWeight: string;
  fontStyle: string;
  color: string;
  backgroundColor: string;
  fontSize: number;
  textDecoration: string;
}

interface RenderContext {
  x: number;
  y: number;
  width: number;
  pageHeight: number;
  bottomMargin: number;
  lineHeight: number;
  style: TextStyle;
}

/**
 * PDF Generation Service
 * Handles template-based PDF generation for work items
 */
export class PdfGenerationService {

  /**
   * Generate PDF based on template configuration and work item data
   */
  static async generatePdf(options: PdfGenerationOptions): Promise<void> {
    const { template, workItemData, filename } = options;
    
    // Create PDF document with default settings
    const doc = new jsPDF({ 
      unit: "mm", 
      format: "a4", 
      orientation: options.pageSettings?.orientation || "portrait" 
    });
    
    const margin = options.pageSettings?.margins || { top: 20, right: 20, bottom: 20, left: 20 };
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const contentWidth = pageWidth - margin.left - margin.right;

    let cursorY = margin.top;
    
    // Render header section
    cursorY = await this.renderHeader(doc, workItemData, template, margin.left, cursorY, contentWidth, pageHeight, margin.bottom);
    
    // Render fields by section
    const fieldsBySection = this.groupFieldsBySection(template.fields);
    
    // Render metadata section
    if (fieldsBySection.has('metadata')) {
      cursorY = await this.renderSection(doc, 'Metadata', fieldsBySection.get('metadata')!, workItemData, margin.left, cursorY, contentWidth, pageHeight, margin.bottom);
    }
    
    // Render content section
    if (fieldsBySection.has('content')) {
      cursorY = await this.renderSection(doc, 'Content', fieldsBySection.get('content')!, workItemData, margin.left, cursorY, contentWidth, pageHeight, margin.bottom);
    }
    
    // For INTERNAL and EXTERNAL templates: Render additional text box fields that aren't in the hardcoded content section
    // This allows printing of work item type-specific fields (e.g., Impact Assessment for Requirements, Repro Steps for Bugs)
    if (template.type === PdfTemplateType.INTERNAL || template.type === PdfTemplateType.EXTERNAL) {
      cursorY = await this.renderDynamicContentFields(doc, workItemData, template, margin.left, cursorY, contentWidth, pageHeight, margin.bottom);
    }
    
    // Render relations section (links) if enabled and there are actual links
    if (template.includeLinks && workItemData.links && this.hasActualLinks(workItemData.links)) {
      cursorY = await this.renderRelationsSection(doc, workItemData, margin.left, cursorY, contentWidth, pageHeight, margin.bottom);
    }
    
    // Render comments/discussion section if enabled (for Internal and Custom templates)
    if (template.includeComments && workItemData.comments && workItemData.comments.length > 0) {
      cursorY = await this.renderCommentsSection(doc, workItemData, margin.left, cursorY, contentWidth, pageHeight, margin.bottom);
    }
    
    // Render attachments section if enabled
    if (template.includeAttachments && workItemData.attachments && workItemData.attachments.length > 0) {
      cursorY = await this.renderAttachmentsSection(doc, workItemData, margin.left, cursorY, contentWidth, pageHeight, margin.bottom);
    }
    
    // Render custom fields section for Internal and External templates (always include all)
    // For Custom template, only include selected custom fields
    if (workItemData.customFields && Object.keys(workItemData.customFields).length > 0) {
      let customFieldsToRender = workItemData.customFields;
      
      // For custom template, filter to only selected fields
      if (template.type === PdfTemplateType.CUSTOM && options.selectedCustomFields) {
        customFieldsToRender = {};
        options.selectedCustomFields.forEach(fieldName => {
          if (workItemData.customFields![fieldName] !== undefined) {
            customFieldsToRender[fieldName] = workItemData.customFields![fieldName];
          }
        });
      }
      
      if (Object.keys(customFieldsToRender).length > 0) {
        cursorY = await this.renderCustomFieldsSectionDirect(doc, customFieldsToRender, margin.left, cursorY, contentWidth, pageHeight, margin.bottom);
      }
    }
    
    // Generate and save the PDF
    const pdfFilename = filename || generatePdfFilename(workItemData.projectName, workItemData.id, workItemData.title);
    doc.save(pdfFilename);
  }

  /**
   * Get work item type icon (text abbreviation) based on work item type
   * Using text instead of emojis for PDF compatibility
   */
  private static getWorkItemTypeIcon(workItemType: string): string {
    // Return the full work item type name in uppercase inside brackets
    return `[${workItemType.toUpperCase()}]`;
  }

  /**
   * Check if there are actual work item links (not just empty arrays)
   */
  private static hasActualLinks(links: WorkItemLinks): boolean {
    return !!(
      (links.parent && links.parent.length > 0) ||
      (links.children && links.children.length > 0) ||
      (links.related && links.related.length > 0)
    );
  }

  /**
   * Render the header section with work item ID and title
   */
  private static async renderHeader(
    doc: jsPDF, 
    workItemData: ComprehensiveWorkItemData, 
    template: PdfTemplateConfig,
    x: number, 
    y: number, 
    width: number, 
    pageHeight: number, 
    bottomMargin: number
  ): Promise<number> {
    
    // Add project name FIRST with yellow background
    doc.setFontSize(14);
    doc.setFont("helvetica", "normal");
    const projectText = `Project: ${workItemData.projectName}`;
    const projectTextHeight = 6; // Approximate height for 14pt font
    
    // Draw yellow background for project name
    doc.setFillColor(255, 255, 0); // Yellow background
    doc.rect(x - 2, y - 4, width + 4, projectTextHeight + 2, 'F');
    
    // Draw project text
    doc.setTextColor(0, 0, 0);
    y = this.drawTextBlock(doc, projectText, x, y, width, pageHeight, bottomMargin);
    y += 6; // Add spacing after project name
    
    // NOW add work item ID + Type + Title
    doc.setFontSize(18);
    doc.setFont("helvetica", "bold");
    
    // Make work item ID clickable for all templates
    const idText = `#${workItemData.id}`;
    
    // Get the work item type icon
    const typeIcon = this.getWorkItemTypeIcon(workItemData.workItemType);
    
    // Combine ID and icon for width calculation
    const idWithIcon = `${idText} ${typeIcon}`;
    const idWithIconWidth = doc.getTextWidth(idWithIcon);
    
    const colonAndSpace = `: `;
    const colonSpaceWidth = doc.getTextWidth(colonAndSpace);
    
    // Construct the Azure DevOps work item URL
    const encodedProjectName = encodeURIComponent(workItemData.projectName);
    const workItemUrl = `https://dev.azure.com/${workItemData.organizationName}/${encodedProjectName}/_workitems/edit/${workItemData.id}/`;
    
    // Calculate available width for title after ID+icon and colon
    const titleStartX = x + idWithIconWidth + colonSpaceWidth;
    const availableTitleWidth = width - idWithIconWidth - colonSpaceWidth;
    
    // Split title into lines that fit the available width
    const titleLines = doc.splitTextToSize(workItemData.title, availableTitleWidth);
    const totalHeaderHeight = titleLines.length * 8; // 8mm per line for 18pt font
    
    // Draw yellow background for the entire header (ID + icon + title)
    doc.setFillColor(255, 255, 0); // Yellow background
    doc.rect(x - 2, y - 6, width + 4, totalHeaderHeight + 4, 'F');
    
    // Reset text color to black for visibility on yellow background
    doc.setTextColor(0, 0, 0);
    
    // Add the ID and icon as one clickable link
    doc.textWithLink(idWithIcon, x, y, { url: workItemUrl });
    
    // Add visual indication that it's a link (underline) for Internal template
    if (template.type === PdfTemplateType.INTERNAL) {
      doc.setDrawColor(0, 0, 255);
      doc.setLineWidth(0.2);
      doc.line(x, y + 1, x + idWithIconWidth, y + 1);
      doc.setDrawColor(0, 0, 0);
    }
    
    // Add colon and space after the ID and icon
    doc.text(colonAndSpace, x + idWithIconWidth, y);
    
    // Add title lines with proper wrapping
    let currentY = y;
    for (let i = 0; i < titleLines.length; i++) {
      if (i === 0) {
        // First line continues on the same line as the ID
        doc.text(titleLines[i], titleStartX, currentY);
      } else {
        // Subsequent lines start from the left margin with proper indentation
        currentY += 8; // Move to next line
        doc.text(titleLines[i], titleStartX, currentY);
      }
    }
    
    y = currentY + 10; // Add spacing after title

    // Render header fields - now shows all fields, even empty ones (but skip title since it's in header)
    doc.setFontSize(12);
    const headerFields = template.fields.filter(field => 
      field.section === 'header' && 
      field.fieldName !== 'System.Id' && 
      field.fieldName !== 'System.Title' // Skip both ID and Title
    );
    
    for (const field of headerFields) {
      const rawValue = this.getFieldValue(workItemData, field);
      const formattedValue = this.formatFieldValue(rawValue, field.renderType);
      y = this.drawTextBlock(doc, `${field.displayName}: ${formattedValue}`, x, y, width, pageHeight, bottomMargin);
    }
    
    return y + 4; // Add some spacing after header
  }

  /**
   * Render a section with its fields
   */
  private static async renderSection(
    doc: jsPDF,
    sectionTitle: string,
    fields: PdfFieldConfig[],
    workItemData: ComprehensiveWorkItemData,
    x: number,
    y: number,
    width: number,
    pageHeight: number,
    bottomMargin: number
  ): Promise<number> {
    
    if (!fields || fields.length === 0) return y;
    
    // Filter fields to only include those that actually exist in the work item
    // For content fields, skip if the field doesn't exist in allFields at all (not just empty)
    const fieldsToRender = fields.filter(field => {
      // For metadata section, always show all fields
      if (sectionTitle === 'Metadata') return true;
      
      // For content section, only show fields that exist in the work item type
      // Check if the field exists in allFields (undefined means the field doesn't exist for this work item type)
      const fieldValue = workItemData.allFields?.[field.fieldName];
      return fieldValue !== undefined;
    });
    
    // If no fields to render after filtering, skip the section
    if (fieldsToRender.length === 0) return y;
    
    // Section title
    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    y = this.drawTextBlock(doc, sectionTitle, x, y, width, pageHeight, bottomMargin);
    y += 2;
    
    // Reset font for field content
    doc.setFontSize(12);
    doc.setFont("helvetica", "normal");
    
    // Render each field in the section
    for (const field of fieldsToRender) {
      const rawValue = this.getFieldValue(workItemData, field);
      
      if (field.renderType === 'richText') {
        // For rich text fields like Description, render with HTML processing
        const formattedValue = this.formatFieldValue(rawValue, field.renderType);
        y = this.drawTextBlock(doc, `${field.displayName}:`, x, y, width, pageHeight, bottomMargin);
        y += 2;
        if (rawValue && String(rawValue).trim()) {
          // Only do rich text processing if there's actual content
          y = await this.renderRichText(doc, String(rawValue), x, y, width, pageHeight, bottomMargin);
        } else {
          // Show "(No value set)" for empty rich text fields
          y = this.drawTextBlock(doc, formattedValue, x, y, width, pageHeight, bottomMargin);
        }
      } else {
        // For all other field types, format the value consistently
        const formattedValue = this.formatFieldValue(rawValue, field.renderType);
        y = this.drawTextBlock(doc, `${field.displayName}: ${formattedValue}`, x, y, width, pageHeight, bottomMargin);
      }
      y += 1; // Add small spacing between fields
    }
    
    return y + 3; // Add spacing after section
  }

  /**
   * Render relations/links section
   */
  private static async renderRelationsSection(
    doc: jsPDF,
    workItemData: ComprehensiveWorkItemData,
    x: number,
    y: number,
    width: number,
    pageHeight: number,
    bottomMargin: number
  ): Promise<number> {
    
    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    y = this.drawTextBlock(doc, "Related Work Items", x, y, width, pageHeight, bottomMargin);
    y += 2;
    
    doc.setFontSize(12);
    doc.setFont("helvetica", "normal");
    
    const links = workItemData.links!;
    
    if (links.parent && links.parent.length > 0) {
      y = this.drawTextBlock(doc, "Parent Items:", x, y, width, pageHeight, bottomMargin);
      for (const parent of links.parent) {
        y = this.renderClickableWorkItemLink(doc, parent, workItemData, x + 4, y, width - 4, pageHeight, bottomMargin);
      }
      y += 2;
    }
    
    if (links.children && links.children.length > 0) {
      y = this.drawTextBlock(doc, "Child Items:", x, y, width, pageHeight, bottomMargin);
      for (const child of links.children) {
        y = this.renderClickableWorkItemLink(doc, child, workItemData, x + 4, y, width - 4, pageHeight, bottomMargin);
      }
      y += 2;
    }
    
    if (links.related && links.related.length > 0) {
      y = this.drawTextBlock(doc, "Related Items:", x, y, width, pageHeight, bottomMargin);
      for (const related of links.related) {
        y = this.renderClickableWorkItemLink(doc, related, workItemData, x + 4, y, width - 4, pageHeight, bottomMargin);
      }
      y += 2;
    }
    
    return y + 3;
  }

  /**
   * Render a clickable work item link with blue color and underline
   */
  private static renderClickableWorkItemLink(
    doc: jsPDF,
    linkedItem: { id: number; title: string; workItemType: string },
    workItemData: ComprehensiveWorkItemData,
    x: number,
    y: number,
    width: number,
    pageHeight: number,
    bottomMargin: number
  ): number {
    // Check for page break
    const lineHeight = 6;
    if (y + lineHeight > pageHeight - bottomMargin) {
      doc.addPage();
      y = 20; // top margin for new page
    }
    
    // Get the work item type icon
    const typeIcon = this.getWorkItemTypeIcon(linkedItem.workItemType);
    
    // Build the link text with work item type
    const linkText = `• ${linkedItem.title} (#${linkedItem.id} ${typeIcon})`;
    
    // Build the Azure DevOps work item URL
    const encodedProjectName = encodeURIComponent(workItemData.projectName);
    const workItemUrl = `https://dev.azure.com/${workItemData.organizationName}/${encodedProjectName}/_workitems/edit/${linkedItem.id}/`;
    
    // Set blue color for the link
    doc.setTextColor(0, 0, 255);
    
    // Split text to handle wrapping
    const lines = doc.splitTextToSize(linkText, width);
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      
      // Check for page break again for each line
      if (y + lineHeight > pageHeight - bottomMargin) {
        doc.addPage();
        y = 20;
      }
      
      // Get text width for underline
      const textWidth = doc.getTextWidth(line);
      
      // Draw the text
      doc.text(line, x, y);
      
      // Add clickable link area (only for the first line, linking the whole thing)
      if (i === 0) {
        doc.link(x, y - 4, Math.min(textWidth, width), lineHeight, { url: workItemUrl });
      }
      
      // Draw underline to indicate it's a link
      doc.setDrawColor(0, 0, 255);
      doc.setLineWidth(0.2);
      doc.line(x, y + 1, x + Math.min(textWidth, width), y + 1);
      
      y += lineHeight;
    }
    
    // Reset text color to black
    doc.setTextColor(0, 0, 0);
    doc.setDrawColor(0, 0, 0);
    
    return y;
  }

  /**
   * Process mentions in comment text
   * Replaces Azure DevOps mention GUIDs with display names or cleans them up
   */
  private static processMentions(commentText: string): string {
    if (!commentText) return commentText;
    
    let processedText = commentText;
    
    // Pattern 1: HTML anchor tags with data-vss-mention attribute (preserve the display name)
    // Example: <a href="#" data-vss-mention="version:2.0,id:GUID">@DisplayName</a>
    processedText = processedText.replace(
      /<a[^>]*data-vss-mention[^>]*>(@[^<]+)<\/a>/gi,
      '$1'
    );
    
    // Pattern 2: @<GUID> mentions without proper display name - replace with generic mention
    // Match GUIDs in the format: @<XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX>
    // Also handle HTML-encoded angle brackets: @&lt;GUID&gt;
    processedText = processedText.replace(
      /@(?:<|&lt;)[A-F0-9-]+(?:>|&gt;)/gi,
      '@[User]'
    );
    
    return processedText;
  }

  /**
   * Render comments section
   */
  private static async renderCommentsSection(
    doc: jsPDF,
    workItemData: ComprehensiveWorkItemData,
    x: number,
    y: number,
    width: number,
    pageHeight: number,
    bottomMargin: number
  ): Promise<number> {
    
    // Section title
    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    y = this.drawTextBlock(doc, "Discussion", x, y, width, pageHeight, bottomMargin);
    y += 4;
    
    const comments = workItemData.comments!;
    
    for (const comment of comments) {
      // Check if we need a new page
      if (y > pageHeight - bottomMargin - 40) {
        doc.addPage();
        y = 20;
      }
      
      // Comment header (user name and date)
      doc.setFontSize(10);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(0, 0, 0);
      
      // Extract author name
      const userName = comment.createdBy?.displayName || 'Unknown User';
      const userNameWidth = doc.getTextWidth(userName);
      doc.text(userName, x, y);
      
      // Date in gray next to the name
      doc.setFont("helvetica", "normal");
      doc.setTextColor(100, 100, 100); // Gray
      const commentDate = comment.createdDate || new Date();
      const formattedDate = new Date(commentDate).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      });
      doc.text(` • ${formattedDate}`, x + userNameWidth, y);
      y += 4;
      
      // Separator line
      doc.setDrawColor(220, 220, 220);
      doc.setLineWidth(0.3);
      doc.line(x, y, x + width, y);
      y += 3;
      
      // Comment text (preserve HTML formatting)
      doc.setFontSize(10);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(0, 0, 0); // Black
      
      if (comment.text && comment.text.trim()) {
        // Process mentions in comment text before rendering
        const processedText = this.processMentions(comment.text);
        y = await this.renderRichText(doc, processedText, x + 4, y, width - 8, pageHeight, bottomMargin);
      } else {
        y = this.drawTextBlock(doc, "(No comment text)", x + 4, y, width - 8, pageHeight, bottomMargin);
      }
      
      y += 2;
      
      y += 4; // Space between comments
    }
    
    // Reset text color
    doc.setTextColor(0, 0, 0);
    
    return y + 2;
  }

  /**
   * Render attachments section
   */
  private static async renderAttachmentsSection(
    doc: jsPDF,
    workItemData: ComprehensiveWorkItemData,
    x: number,
    y: number,
    width: number,
    pageHeight: number,
    bottomMargin: number
  ): Promise<number> {
    
    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    y = this.drawTextBlock(doc, "Attachments", x, y, width, pageHeight, bottomMargin);
    y += 2;
    
    doc.setFontSize(12);
    doc.setFont("helvetica", "normal");
    
    const attachments = workItemData.attachments!;
    
    for (const attachment of attachments) {
      const sizeText = attachment.size ? ` (${Math.round(attachment.size / 1024)} KB)` : '';
      y = this.drawTextBlock(doc, `• ${attachment.name}${sizeText}`, x, y, width, pageHeight, bottomMargin);
      if (attachment.comment) {
        y = this.drawTextBlock(doc, `  Comment: ${attachment.comment}`, x, y, width, pageHeight, bottomMargin);
      }
    }
    
    return y + 3;
  }

  /**
   * Render dynamic content fields for Internal template only
   * This renders ALL text box fields that aren't already in the hardcoded metadata or content sections
   */
  private static async renderDynamicContentFields(
    doc: jsPDF,
    workItemData: ComprehensiveWorkItemData,
    template: PdfTemplateConfig,
    x: number,
    y: number,
    width: number,
    pageHeight: number,
    bottomMargin: number
  ): Promise<number> {
    
    // Get all fields that are already rendered in metadata or content sections
    const renderedFields = new Set<string>();
    
    // Add metadata fields (fixed list only as user requested)
    renderedFields.add('System.IterationPath');
    renderedFields.add('System.AreaPath');
    renderedFields.add('Microsoft.VSTS.Common.Priority');
    renderedFields.add('System.Tags');
    renderedFields.add('System.CreatedBy');
    renderedFields.add('System.CreatedDate');
    renderedFields.add('System.ChangedBy');
    renderedFields.add('System.ChangedDate');
    
    // Add fields from the template's content section
    if (template.fields) {
      template.fields.forEach(field => {
        renderedFields.add(field.fieldName);
      });
    }
    
    // System fields that should never be rendered as content
    const systemFieldsToSkip = [
      'System.Id',
      'System.Title',
      'System.WorkItemType',
      'System.State',
      'System.AssignedTo',
      'System.Rev',
      'System.AuthorizedDate',
      'System.RevisedDate',
      'System.Watermark',
      'System.AuthorizedAs',
      'System.PersonId',
      'System.BoardColumn',
      'System.BoardColumnDone',
      'System.BoardLane',
      'System.Reason',
      'System.CommentCount',
      'System.TeamProject',
      'System.History',
      'System.RelatedLinkCount',
      'System.AttachedFileCount',
      'System.HyperLinkCount',
      'System.ExternalLinkCount',
      'System.RemoteLinkCount',
      'System.NodeName',
      'System.AreaId',
      'System.AreaLevel1',
      'System.IterationId',
      'System.IterationLevel1',
      // VSTS tracking/metadata fields (not content)
      'Microsoft.VSTS.Common.StateChangeDate',
      'Microsoft.VSTS.Common.ActivatedDate',
      'Microsoft.VSTS.Common.ActivatedBy',
      'Microsoft.VSTS.Common.ResolvedDate',
      'Microsoft.VSTS.Common.ResolvedBy',
      'Microsoft.VSTS.Common.ClosedDate',
      'Microsoft.VSTS.Common.ClosedBy',
      'Microsoft.VSTS.Common.Severity',
      'Microsoft.VSTS.Common.BacklogPriority',
      'Microsoft.VSTS.Common.StackRank',
      'Microsoft.VSTS.Common.Triage',
      'Microsoft.VSTS.Common.ValueArea',
      'Microsoft.VSTS.Scheduling.RemainingWork',
      'Microsoft.VSTS.Scheduling.CompletedWork',
      'Microsoft.VSTS.Scheduling.StartDate',
      'Microsoft.VSTS.Scheduling.FinishDate',
      'Microsoft.VSTS.Scheduling.TargetDate',
      'Microsoft.VSTS.Build.IntegrationBuild',
      'Microsoft.VSTS.Build.FoundIn',
      // Boolean/checkbox fields (not text content)
      'Microsoft.VSTS.Common.Blocked',
      'Microsoft.VSTS.CMMI.Committed',
      'Microsoft.VSTS.CMMI.Blocked',
      // CMMI classification fields that are dropdowns/pickers, not text boxes
      'Microsoft.VSTS.CMMI.RequirementType',
      'Microsoft.VSTS.CMMI.UserAcceptanceTest'
    ];
    
    // Find all fields with values that haven't been rendered yet
    const dynamicFields: Array<{ name: string; value: any; isHtml: boolean }> = [];
    
    if (workItemData.allFields) {
      for (const [fieldName, fieldValue] of Object.entries(workItemData.allFields)) {
        // Skip if already rendered
        if (renderedFields.has(fieldName)) continue;
        
        // Skip system fields
        if (systemFieldsToSkip.includes(fieldName)) continue;
        
        // Skip Microsoft.TeamFoundation.* fields (internal)
        if (fieldName.startsWith('Microsoft.TeamFoundation.')) continue;
        
        // Skip empty values
        if (fieldValue === undefined || fieldValue === null || fieldValue === '') continue;
        
        // Only include HTML/rich text fields (custom textboxes)
        // Regular custom fields (non-HTML) will be rendered in the Custom Fields section
        const isString = typeof fieldValue === 'string';
        
        if (!isString) {
          // Skip non-string fields
          continue;
        }
        
        // Check if it's an HTML/rich text field
        const isHtml = /<[^>]+>/.test(fieldValue);
        
        // ONLY add HTML/rich text fields (custom textboxes) - skip regular text fields
        if (!isHtml) {
          continue;
        }
        
        // Add to dynamic fields
        dynamicFields.push({
          name: fieldName,
          value: fieldValue,
          isHtml: true
        });
      }
    }
    
    // Render each dynamic field
    for (const field of dynamicFields) {
      // Try to get the actual display name from customFields metadata, otherwise format the field name
      let displayName = this.formatFieldName(field.name);
      
      // Check if we have the display name from Azure DevOps metadata
      if (workItemData.customFields && workItemData.customFields[field.name]) {
        const fieldData = workItemData.customFields[field.name];
        if (typeof fieldData === 'object' && fieldData.displayName) {
          displayName = fieldData.displayName;
        }
      }
      
      // Render field label
      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      y = this.drawTextBlock(doc, `${displayName}:`, x, y, width, pageHeight, bottomMargin);
      y += 2;
      
      // Render field value
      doc.setFont("helvetica", "normal");
      if (field.isHtml) {
        // Render as rich text with HTML formatting (like Description field)
        y = await this.renderRichText(doc, String(field.value), x, y, width, pageHeight, bottomMargin);
      } else {
        // Render as plain text
        y = this.drawTextBlock(doc, String(field.value), x, y, width, pageHeight, bottomMargin);
      }
      
      y += 3; // Add spacing after each field
    }
    
    return y;
  }

  /**
   * Render custom fields section
   */
  private static async renderCustomFieldsSection(
    doc: jsPDF,
    workItemData: ComprehensiveWorkItemData,
    x: number,
    y: number,
    width: number,
    pageHeight: number,
    bottomMargin: number
  ): Promise<number> {
    
    if (!workItemData.customFields || Object.keys(workItemData.customFields).length === 0) {
      return y;
    }
    
    const customFields = workItemData.customFields;
    
    // Filter out custom textboxes (html fields) - they are already rendered in the textboxes section
    const nonTextboxFields = Object.entries(customFields).filter(([fieldName, fieldData]) => {
      const fieldType = (typeof fieldData === 'object' && fieldData.fieldType) 
        ? String(fieldData.fieldType).toLowerCase() 
        : '';
      const fieldValue = (typeof fieldData === 'object' && fieldData.hasOwnProperty('value')) 
        ? fieldData.value 
        : fieldData;
      
      // Exclude html/richtext fields as they are custom textboxes
      // Check field type AND also check if content looks like HTML
      const isHtmlField = fieldType === 'html' || fieldType.includes('html');
      const hasHtmlContent = PdfGenerationService.isRichTextContent(fieldValue, fieldType);
      
      return !isHtmlField && !hasHtmlContent;
    });
    
    // If no non-textbox custom fields, don't render this section
    if (nonTextboxFields.length === 0) {
      return y;
    }
    
    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    y = this.drawTextBlock(doc, "Custom Fields", x, y, width, pageHeight, bottomMargin);
    y += 2;
    
    doc.setFontSize(12);
    doc.setFont("helvetica", "normal");
    
    // Sort custom fields alphabetically by display name for consistent output
    const sortedFields = nonTextboxFields.sort(([fieldNameA, fieldDataA], [fieldNameB, fieldDataB]) => {
      const displayNameA = (typeof fieldDataA === 'object' && fieldDataA.displayName) 
        ? fieldDataA.displayName 
        : this.formatFieldName(fieldNameA);
      const displayNameB = (typeof fieldDataB === 'object' && fieldDataB.displayName) 
        ? fieldDataB.displayName 
        : this.formatFieldName(fieldNameB);
      return displayNameA.localeCompare(displayNameB);
    });
    
    for (const [fieldName, fieldData] of sortedFields) {
      // Use the actual display name from Azure DevOps if available, otherwise format the field name
      const displayName = (typeof fieldData === 'object' && fieldData.displayName) 
        ? fieldData.displayName 
        : this.formatFieldName(fieldName);
      
      // Get the actual value (handle both old and new format)
      const actualValue = (typeof fieldData === 'object' && fieldData.hasOwnProperty('value')) 
        ? fieldData.value 
        : fieldData;
      
      const formattedValue = this.formatCustomFieldValue(actualValue);
      
      if (formattedValue && formattedValue.trim()) {
        y = this.drawTextBlock(doc, `${displayName}: ${formattedValue}`, x, y, width, pageHeight, bottomMargin);
        y += 1; // Add small spacing between fields
      }
    }
    
    return y + 3;
  }

  /**
   * Get field value from work item data
   */
  private static getFieldValue(workItemData: ComprehensiveWorkItemData, field: PdfFieldConfig): string | string[] | Date | number | null {
    // Map field names to work item data properties
    switch (field.fieldName) {
      case 'System.Id':
        return workItemData.id.toString();
      case 'System.Title':
        return workItemData.title;
      case 'System.State':
        return workItemData.state;
      case 'System.AssignedTo':
        return workItemData.assignedTo || null;
      case 'System.CreatedBy':
        return workItemData.createdBy || null;
      case 'System.IterationPath':
        return workItemData.iterationPath || null;
      case 'System.AreaPath':
        return workItemData.areaPath || null;
      case 'Microsoft.VSTS.Common.Priority':
        return workItemData.priority?.toString() || null;
      case 'System.Tags':
        return workItemData.tags || null;
      case 'System.Description':
        return workItemData.description || null;
      case 'Microsoft.VSTS.Common.AcceptanceCriteria':
        return workItemData.acceptanceCriteria || null;
      case 'Microsoft.VSTS.TCM.ReproSteps':
        return workItemData.reproductionSteps || null;
      case 'System.CreatedDate':
        return workItemData.createdDate || null;
      case 'System.ChangedDate':
        return workItemData.changedDate || null;
      case 'System.ChangedBy':
        return workItemData.allFields?.[field.fieldName] || null;
      default:
        // Try to get from allFields or customFields
        return workItemData.allFields?.[field.fieldName] || workItemData.customFields?.[field.fieldName] || null;
    }
  }

  /**
   * Group fields by section
   */
  private static groupFieldsBySection(fields: PdfFieldConfig[]): Map<string, PdfFieldConfig[]> {
    const sectionMap = new Map<string, PdfFieldConfig[]>();
    
    fields.forEach(field => {
      if (!sectionMap.has(field.section)) {
        sectionMap.set(field.section, []);
      }
      sectionMap.get(field.section)!.push(field);
    });
    
    // Sort fields within each section by order
    sectionMap.forEach(sectionFields => {
      sectionFields.sort((a, b) => a.order - b.order);
    });
    
    return sectionMap;
  }

  /**
   * Format field name for display
   */
  private static formatFieldName(fieldName: string): string {
    // Convert field names like "Custom.MyField" to "My Field"
    const parts = fieldName.split('.');
    let lastPart = parts[parts.length - 1];
    
    // Remove "Html" suffix if present (e.g., "ImpactAssessmentHtml" -> "ImpactAssessment")
    if (lastPart.endsWith('Html')) {
      lastPart = lastPart.slice(0, -4);
    }
    
    // Handle common separators first (underscores, hyphens)
    let formatted = lastPart.replace(/[_-]/g, ' ');
    
    // Add spaces before capital letters (camelCase like "MyFieldName")
    formatted = formatted.replace(/([a-z])([A-Z])/g, '$1 $2');
    
    // Add space before numbers that follow letters
    formatted = formatted.replace(/([a-zA-Z])([0-9])/g, '$1 $2');
    
    // For all-lowercase concatenated words, try some common patterns
    if (formatted === lastPart && !/[A-Z\s_-]/.test(formatted)) {
      // Handle specific known patterns for common word endings
      formatted = formatted
        .replace(/field$/i, ' Field')
        .replace(/name$/i, ' Name')
        .replace(/type$/i, ' Type')
        .replace(/date$/i, ' Date')
        .replace(/time$/i, ' Time')
        .replace(/id$/i, ' ID')
        .replace(/code$/i, ' Code')
        .replace(/status$/i, ' Status')
        .replace(/value$/i, ' Value')
        // Handle common prefixes
        .replace(/^custom/i, 'Custom ')
        .replace(/^user/i, 'User ')
        .replace(/^system/i, 'System ')
        .replace(/^work/i, 'Work ')
        .replace(/^project/i, 'Project ');
      
      // If still no spaces, try to split long words at a reasonable point
      if (!formatted.includes(' ') && formatted.length > 6) {
        // For concatenated words - try to find word boundaries
        const wordPatterns = [
          { pattern: /(text)(box)/i, replacement: '$1 $2' },
          { pattern: /(custom)(text|field|box|name|type|date|id)/i, replacement: '$1 $2' },
          { pattern: /(shahid|thirsd)(custom|text|field|box)/i, replacement: '$1 $2' },
          { pattern: /([a-z]{3,})(custom)/i, replacement: '$1 $2' },
          { pattern: /(custom)([a-z]{3,})/i, replacement: '$1 $2' },
          { pattern: /(field)(name|type|id)/i, replacement: '$1 $2' },
          { pattern: /([a-z]{6,})([a-z]{4,})/, replacement: '$1 $2' } // Split long concatenated words
        ];
        
        for (const split of wordPatterns) {
          const newFormatted = formatted.replace(split.pattern, split.replacement);
          if (newFormatted !== formatted) {
            formatted = newFormatted;
            break;
          }
        }
      }
    }
    
    // Clean up multiple spaces and trim
    formatted = formatted.replace(/\s+/g, ' ').trim();
    
    // Capitalize first letter of each word
    return formatted.split(' ')
                   .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
                   .join(' ');
  }

  /**
   * Format field value for display in PDF (handles empty values)
   */
  private static formatFieldValue(value: any, renderType?: string): string {
    if (value === null || value === undefined) {
      return '(No value set)';
    }
    
    // Handle empty strings
    if (value === '') {
      return '(No value set)';
    }
    
    // Handle arrays (multi-value fields like tags)
    if (Array.isArray(value)) {
      const filteredValues = value.map(v => String(v).trim()).filter(v => v);
      return filteredValues.length > 0 ? filteredValues.join(', ') : '(No value set)';
    }
    
    // Handle objects (user fields, etc.)
    if (typeof value === 'object') {
      if (value.displayName) {
        return String(value.displayName).trim() || '(No value set)';
      }
      if (value.name) {
        return String(value.name).trim() || '(No value set)';
      }
      // For other objects, try to stringify meaningfully
      const stringValue = String(value).trim();
      return stringValue && stringValue !== '[object Object]' ? stringValue : '(No value set)';
    }
    
    // Handle dates
    if (value instanceof Date) {
      return value.toLocaleDateString();
    }
    
    // Handle boolean values
    if (typeof value === 'boolean') {
      return value ? 'Yes' : 'No';
    }
    
    // Default string conversion
    const stringValue = String(value).trim();
    return stringValue || '(No value set)';
  }

  /**
   * Determine if a custom field contains rich text content (HTML)
   * This helps decide whether to render with rich text processing or as plain text
   */
  private static isRichTextContent(value: any, fieldType?: string): boolean {
    if (!value) return false;
    
    const stringValue = String(value).trim();
    if (!stringValue) return false;
    
    // Check field type first - Azure DevOps HTML fields typically have type 'html'
    if (fieldType && (fieldType.toLowerCase() === 'html' || fieldType.toLowerCase().includes('html'))) {
      return true;
    }
    
    // Check for HTML tags in the content
    const htmlTagPattern = /<[^>]+>/;
    if (htmlTagPattern.test(stringValue)) {
      return true;
    }
    
    // Check for common rich text indicators
    const richTextIndicators = [
      '&lt;', '&gt;', '&amp;', // HTML entities
      '<div', '<p', '<span', '<br', '<img', // Common HTML tags
      '<strong', '<em', '<b>', '<i>', // Text formatting
      '<ul', '<ol', '<li', // Lists
      '<a href', // Links
      'style=', 'class=' // CSS styling
    ];
    
    return richTextIndicators.some(indicator => 
      stringValue.toLowerCase().includes(indicator.toLowerCase())
    );
  }

  /**
   * Format custom field value for display
   * Now properly handles empty text boxes and custom fields
   */
  private static formatCustomFieldValue(value: any): string {
    if (value === null || value === undefined) {
      return '(No value set)';
    }
    
    // Handle empty strings for text boxes - show them as empty instead of "(No value set)"
    if (value === '') {
      return ''; // Show empty text boxes as blank rather than "(No value set)"
    }
    
    // Handle arrays (multi-value fields like tags)
    if (Array.isArray(value)) {
      const filteredValues = value.map(v => String(v).trim()).filter(v => v);
      return filteredValues.length > 0 ? filteredValues.join(', ') : '';
    }
    
    // Handle objects (user fields, etc.)
    if (typeof value === 'object') {
      if (value.displayName) {
        return String(value.displayName).trim() || '';
      }
      if (value.name) {
        return String(value.name).trim() || '';
      }
      // For other objects, try to stringify meaningfully
      const stringValue = String(value).trim();
      return stringValue && stringValue !== '[object Object]' ? stringValue : '';
    }
    
    // Handle dates
    if (value instanceof Date) {
      return value.toLocaleDateString();
    }
    
    // Handle boolean values
    if (typeof value === 'boolean') {
      return value ? 'Yes' : 'No';
    }
    
    // Default string conversion
    const stringValue = String(value).trim();
    return stringValue;
  }

  /**
   * Render custom fields section directly from custom fields object
   */
  private static async renderCustomFieldsSectionDirect(
    doc: jsPDF,
    customFields: { [fieldName: string]: any },
    x: number,
    y: number,
    width: number,
    pageHeight: number,
    bottomMargin: number
  ): Promise<number> {
    
    if (!customFields || Object.keys(customFields).length === 0) {
      return y;
    }
    
    // Filter out custom textboxes (html fields) - they are already rendered in the textboxes section
    const nonTextboxFields = Object.entries(customFields).filter(([fieldName, fieldData]) => {
      const fieldType = (typeof fieldData === 'object' && fieldData.fieldType) 
        ? String(fieldData.fieldType).toLowerCase() 
        : '';
      const fieldValue = (typeof fieldData === 'object' && fieldData.hasOwnProperty('value')) 
        ? fieldData.value 
        : fieldData;
      
      // Exclude html/richtext fields as they are custom textboxes
      // Check field type AND also check if content looks like HTML
      const isHtmlField = fieldType === 'html' || fieldType.includes('html');
      const hasHtmlContent = PdfGenerationService.isRichTextContent(fieldValue, fieldType);
      
      return !isHtmlField && !hasHtmlContent;
    });
    
    // If no non-textbox custom fields, don't render this section
    if (nonTextboxFields.length === 0) {
      return y;
    }
    
    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    y = this.drawTextBlock(doc, "Custom Fields", x, y, width, pageHeight, bottomMargin);
    y += 2;
    
    doc.setFontSize(12);
    doc.setFont("helvetica", "normal");
    
    // Sort custom fields alphabetically by display name for consistent output
    const sortedFields = nonTextboxFields.sort(([fieldNameA, fieldDataA], [fieldNameB, fieldDataB]) => {
      const displayNameA = (typeof fieldDataA === 'object' && fieldDataA.displayName) 
        ? fieldDataA.displayName 
        : this.formatFieldName(fieldNameA);
      const displayNameB = (typeof fieldDataB === 'object' && fieldDataB.displayName) 
        ? fieldDataB.displayName 
        : this.formatFieldName(fieldNameB);
      return displayNameA.localeCompare(displayNameB);
    });
    
    for (const [fieldName, fieldData] of sortedFields) {
      // Use the actual display name from Azure DevOps if available, otherwise format the field name
      const displayName = (typeof fieldData === 'object' && fieldData.displayName) 
        ? fieldData.displayName 
        : this.formatFieldName(fieldName);
      
      // Get the actual value (handle both old and new format)
      const actualValue = (typeof fieldData === 'object' && fieldData.hasOwnProperty('value')) 
        ? fieldData.value 
        : fieldData;
      
      // Get field type to determine rendering approach
      const fieldType = (typeof fieldData === 'object' && fieldData.fieldType) 
        ? fieldData.fieldType 
        : 'string';
      
      // Check if this is a rich text field (HTML content) by looking for HTML tags or field type
      const isRichTextField = this.isRichTextContent(actualValue, fieldType);
      
      if (isRichTextField && actualValue && String(actualValue).trim()) {
        // Render as rich text (like Description field) with full HTML processing
        y = this.drawTextBlock(doc, `${displayName}:`, x, y, width, pageHeight, bottomMargin);
        y += 2;
        y = await this.renderRichText(doc, String(actualValue), x, y, width, pageHeight, bottomMargin);
      } else {
        // Render as simple text
        const formattedValue = this.formatCustomFieldValue(actualValue);
        y = this.drawTextBlock(doc, `${displayName}: ${formattedValue}`, x, y, width, pageHeight, bottomMargin);
      }
      y += 1; // Add small spacing between fields
    }
    
    return y + 3;
  }

  /**
   * Basic text drawing (reused from original implementation)
   */
  private static drawTextBlock(
    doc: jsPDF,
    text: string,
    x: number,
    y: number,
    maxWidth: number,
    pageHeight: number,
    bottomMargin: number,
    lineHeight = 6
  ): number {
    if (!text) return y;
    
    const lines = doc.splitTextToSize(text, maxWidth);
    
    for (const line of lines) {
      // Check for page break
      if (y + lineHeight > pageHeight - bottomMargin) {
        doc.addPage();
        y = 20; // top margin for new page
      }
      doc.text(line, x, y);
      y += lineHeight;
    }
    
    return y;
  }

  /**
   * Render rich text content with full HTML processing, images, and styling
   */
  private static async renderRichText(
    doc: jsPDF,
    htmlContent: string,
    x: number,
    y: number,
    width: number,
    pageHeight: number,
    bottomMargin: number
  ): Promise<number> {
    if (!htmlContent) return y;

    // Convert markdown image syntax to HTML img tags
    const htmlWithImages = this.convertMarkdownImagesToHtml(htmlContent);
    
    // Create DOM element for processing
    const root = document.createElement("div");
    root.innerHTML = htmlWithImages;

    const defaultStyle: TextStyle = {
      fontWeight: "normal",
      fontStyle: "normal",
      color: "#000000",
      backgroundColor: "transparent",
      fontSize: 12,
      textDecoration: "none"
    };

    return await this.renderFlow(doc, root, {
      x,
      y,
      width,
      pageHeight,
      bottomMargin,
      lineHeight: 6,
      style: defaultStyle
    });
  }

  /**
   * Full HTML flow renderer with support for images, styling, links, etc.
   */
  private static async renderFlow(
    doc: jsPDF,
    node: Node,
    ctx: RenderContext
  ): Promise<number> {
    const { x, width, pageHeight, bottomMargin, lineHeight } = ctx;
    let y = ctx.y;
    
    // depth-first, in-order traversal
    async function visit(n: Node, currentStyle: TextStyle, indentLevel: number = 0): Promise<void> {
      const type = n.nodeType;
      if (type === Node.TEXT_NODE) {
        const txt = PdfGenerationService.preserveWhitespace(n.nodeValue || "");
        if (txt.trim()) {
          // Calculate indent based on level and spaces in the text
          const baseIndent = indentLevel * 8; // 8mm per indent level
          const leadingSpaces = txt.match(/^\s*/)?.[0] || "";
          const spaceIndent = leadingSpaces.length * 2; // 2mm per space character
          const totalIndent = baseIndent + spaceIndent;
          
          const indentedX = x + totalIndent;
          const adjustedWidth = width - totalIndent;
          
          // Use styled text block with current style and indentation
          y = PdfGenerationService.drawStyledTextBlock(doc, txt.trim(), indentedX, y, Math.max(adjustedWidth, width * 0.3), pageHeight, bottomMargin, currentStyle, lineHeight);
        } else if (txt.includes('\n')) {
          // Handle whitespace-only text nodes that contain newlines (creates spacing between elements like images)
          // But use minimal spacing to avoid double-spacing with image spacing
          const newlineCount = (txt.match(/\n/g) || []).length;
          y += Math.min(newlineCount * 2, 4); // Maximum 4mm spacing from newlines
        }
        return;
      }
      if (type !== Node.ELEMENT_NODE) return;

      const el = n as HTMLElement;
      const tag = el.tagName.toLowerCase();
      
      // Calculate new style for this element
      const newStyle = PdfGenerationService.mergeStyles(currentStyle, PdfGenerationService.getElementStyle(el));
      
      // Detect indentation from CSS styles
      const computedStyle = window.getComputedStyle(el);
      let elementIndent = indentLevel;
      
      // Check for CSS indentation properties
      const paddingLeft = parseFloat(computedStyle.paddingLeft) || 0;
      const marginLeft = parseFloat(computedStyle.marginLeft) || 0;
      const textIndent = parseFloat(computedStyle.textIndent) || 0;
      
      // Convert px to approximate indent levels (assuming 16px = 1 indent level)
      const cssIndent = Math.round((paddingLeft + marginLeft + textIndent) / 16);
      elementIndent = Math.max(indentLevel, cssIndent);
      
      // Line breaks
      if (tag === "br") {
        y += lineHeight;
        return;
      }
      // Horizontal rule
      if (tag === "hr") {
        y = PdfGenerationService.ensureSpace(doc, y, 2, pageHeight, bottomMargin);
        doc.setDrawColor(0, 0, 0);
        doc.line(x, y, x + width, y);
        y += lineHeight;
        return;
      }
      // Images (draw at current flow position)
      if (tag === "img") {
        const src = el.getAttribute("src");
        const alt = el.getAttribute("alt") || "";
        
        if (!src) {
          // No src attribute, show alt text if available
          if (alt) {
            const indentedX = x + (elementIndent * 8);
            const adjustedWidth = width - (elementIndent * 8);
            y = PdfGenerationService.drawStyledTextBlock(doc, alt, indentedX, y, adjustedWidth, pageHeight, bottomMargin, newStyle, lineHeight);
          }
          return;
        }
        
        try {
          // Try to fetch and display the image
          const base64 = await PdfGenerationService.fetchAsDataURL(src);
          const dims = await PdfGenerationService.measureImage(base64);
          const ratio = dims.width / dims.height;
          
          // Calculate available width after indentation
          const imageIndent = elementIndent * 8;
          const imgX = x + imageIndent;
          const availableWidth = width - imageIndent;
          
          // target width fits available content area; keep aspect
          let targetW = Math.min(availableWidth, dims.width * 0.264583); // px->mm approx
          let targetH = targetW / ratio;
          
          // Ensure minimum reasonable size for images, but not larger than available width
          if (targetW < 10) {
            targetW = Math.min(10, availableWidth);
            targetH = targetW / ratio;
          }
          if (targetH < 10) {
            targetH = 10;
            targetW = targetH * ratio;
            // Re-check width constraint
            if (targetW > availableWidth) {
              targetW = availableWidth;
              targetH = targetW / ratio;
            }
          }
          
          // page break if image doesn't fit
          if (y + targetH > pageHeight - bottomMargin) {
            doc.addPage();
            y = 20; // top margin (20mm)
          }
          
          const imgType = base64.startsWith("data:image/jpeg") ? "JPEG" : "PNG";
          
          // Render the image
          doc.addImage(base64, imgType as any, imgX, y, targetW, targetH);
          
          // Check if image is wrapped in a link (parent is <a> tag)
          const parentEl = el.parentElement;
          if (parentEl && parentEl.tagName.toLowerCase() === "a") {
            const href = parentEl.getAttribute("href");
            if (href) {
              // Add a clickable link area over the entire image
              const finalUrl = PdfGenerationService.resolveUrl(href);
              doc.link(imgX, y, targetW, targetH, { url: finalUrl });
            }
          }
          
          y += targetH + 2; // Move Y cursor to bottom of image with minimal spacing (2mm)
        } catch (e) {
          // If fetch fails, show alt text or a placeholder with link if applicable
          const indentedX = x + (elementIndent * 8);
          const adjustedWidth = width - (elementIndent * 8);
          
          // Check if image is wrapped in a link
          const parentEl = el.parentElement;
          const displayText = alt || "[Image not available]";
          
          if (parentEl && parentEl.tagName.toLowerCase() === "a") {
            const href = parentEl.getAttribute("href");
            if (href) {
              const finalUrl = PdfGenerationService.resolveUrl(href);
              const linkText = alt ? `${alt} (${finalUrl})` : `[Image not available] - Link: ${finalUrl}`;
              
              // Draw the text with underline to indicate it's a link
              const linkStyle = { ...newStyle, color: "#0066cc", textDecoration: "underline" };
              const startY = y;
              y = PdfGenerationService.drawStyledTextBlock(doc, linkText, indentedX, y, adjustedWidth, pageHeight, bottomMargin, linkStyle, lineHeight);
              
              // Add clickable link area
              const textHeight = y - startY;
              const textWidth = Math.min(doc.getTextWidth(linkText), adjustedWidth);
              doc.link(indentedX, startY - lineHeight + 2, textWidth, textHeight, { url: finalUrl });
            } else {
              y = PdfGenerationService.drawStyledTextBlock(doc, displayText, indentedX, y, adjustedWidth, pageHeight, bottomMargin, newStyle, lineHeight);
            }
          } else {
            y = PdfGenerationService.drawStyledTextBlock(doc, displayText, indentedX, y, adjustedWidth, pageHeight, bottomMargin, newStyle, lineHeight);
          }
          y += 2; // Add minimal consistent spacing after image placeholder (2mm)
        }
        return;
      }
      // Headings -> bigger font temporarily
      if (/^h[1-6]$/.test(tag)) {
        const level = Number(tag[1]);
        const sizeMap: Record<number, number> = { 1: 18, 2: 16, 3: 14, 4: 13, 5: 12, 6: 12 };
        const headingStyle = { ...newStyle, fontSize: sizeMap[level] || 14, fontWeight: "bold" };
        y += 2;
        for (const c of Array.from(el.childNodes)) await visit(c, headingStyle, elementIndent);
        y += 2;
        return;
      }
      // Pre-formatted text - preserve exact spacing and indentation
      if (tag === "pre") {
        y += 0.5;
        const preText = el.textContent || "";
        const lines = preText.split('\n');
        
        for (const line of lines) {
          if (line.trim() || lines.length > 1) {
            // For pre-formatted text, preserve exact spacing
            const leadingSpaces = line.match(/^\s*/)?.[0] || "";
            const spaceWidth = doc.getTextWidth(" ");
            const preIndentX = x + (leadingSpaces.length * spaceWidth);
            const adjustedWidth = width - (leadingSpaces.length * spaceWidth);
            
            y = PdfGenerationService.drawStyledTextBlock(doc, line.trimStart(), preIndentX, y, Math.max(adjustedWidth, width * 0.3), pageHeight, bottomMargin, newStyle, lineHeight);
          } else {
            y += lineHeight; // Empty line
          }
        }
        y += 2;
        return;
      }
      
      // Paragraph-like blocks: p, div, blockquote
      if (["p", "div", "blockquote"].includes(tag)) {
        y += 1; // Minimal spacing before paragraph
        // Increase indent for blockquotes
        const blockIndent = tag === "blockquote" ? elementIndent + 1 : elementIndent;
        for (const c of Array.from(el.childNodes)) await visit(c, newStyle, blockIndent);
        y += 1; // Minimal spacing after paragraph
        return;
      }
      // Lists
      if (tag === "ul" || tag === "ol") {
        let index = 1;
        
        // Check for CSS list indentation (including padding-inline-start which is common for lists)
        const listPaddingInline = parseFloat(computedStyle.paddingInlineStart || computedStyle.paddingLeft) || 0;
        const listMarginLeft = parseFloat(computedStyle.marginLeft) || 0;
        const totalListPadding = listPaddingInline + listMarginLeft;
        
        // Azure DevOps lists typically have default indentation of ~40px
        // If no CSS indentation detected, apply default list indentation
        let listIndent = elementIndent;
        if (totalListPadding > 0) {
          // Convert px to indent levels (16px = 1 level = 8mm in PDF)
          const cssListIndent = Math.round(totalListPadding / 16);
          listIndent = Math.max(elementIndent, cssListIndent);
        } else {
          // No CSS detected, apply default indentation for lists (about 2.5 indent levels = 20mm = ~40px equivalent)
          listIndent = elementIndent + 1.5;
        }
        
        for (const li of Array.from(el.children)) {
          const bullet = tag === "ol" ? `${index++}. ` : "• ";
          
          // Special handling for list items with increased indentation
          const listIndentX = x + (listIndent * 8);
          const listWidth = width - (listIndent * 8);
          const listItemContent = await PdfGenerationService.renderListItemInline(doc, li, bullet, listIndentX, y, listWidth, pageHeight, bottomMargin, newStyle, lineHeight);
          y = listItemContent;
          y += 2;
        }
        return;
      }
      // Inline containers (span, a, b, i, strong, em, code)
      // Apply styling and continue with children
      if (["span", "b", "i", "strong", "em", "code"].includes(tag)) {
        for (const c of Array.from(el.childNodes)) await visit(c, newStyle, elementIndent);
        return;
      }
      
      // Special handling for links
      if (tag === "a") {
        const href = el.getAttribute("href");
        const linkText = el.textContent || "";
        
        if (href && linkText.trim()) {
          const finalUrl = PdfGenerationService.resolveUrl(href);
          const indentedX = x + (elementIndent * 8);
          const adjustedWidth = width - (elementIndent * 8);
          
          // Style links with blue color and underline
          const linkStyle = { ...newStyle, color: "#0066cc", textDecoration: "underline" };
          const startY = y;
          
          // Render the link text with special styling
          y = PdfGenerationService.drawStyledTextBlock(doc, linkText, indentedX, y, adjustedWidth, pageHeight, bottomMargin, linkStyle, lineHeight);
          
          // Add clickable link area
          const textHeight = y - startY;
          const textWidth = Math.min(doc.getTextWidth(linkText), adjustedWidth);
          doc.link(indentedX, startY - lineHeight + 2, textWidth, textHeight, { url: finalUrl });
        } else {
          // Link without href or text, process children normally
          for (const c of Array.from(el.childNodes)) await visit(c, newStyle, elementIndent);
        }
        return;
      }
      
      // Table handling
      if (tag === "table") {
        y += 1; // Minimal spacing before table
        const tableIndentX = x + (elementIndent * 8);
        const tableWidth = width - (elementIndent * 8);
        y = await PdfGenerationService.renderTable(doc, el as HTMLTableElement, tableIndentX, y, tableWidth, pageHeight, bottomMargin, newStyle, lineHeight);
        y += 1; // Minimal spacing after table
        return;
      }
      
      // Other inline elements
      for (const c of Array.from(el.childNodes)) await visit(c, newStyle, elementIndent);
    }
    await visit(node, ctx.style, 0);
    return y;
  }

  /**
   * Render HTML table with borders and proper structure
   */
  private static async renderTable(
    doc: jsPDF,
    table: HTMLTableElement,
    x: number,
    y: number,
    maxWidth: number,
    pageHeight: number,
    bottomMargin: number,
    baseStyle: TextStyle,
    lineHeight: number
  ): Promise<number> {
    // Extract table data
    const rows: string[][] = [];
    const isHeader: boolean[] = [];
    
    // Process thead
    const thead = table.querySelector('thead');
    if (thead) {
      const headerRows = thead.querySelectorAll('tr');
      headerRows.forEach(tr => {
        const cells: string[] = [];
        tr.querySelectorAll('th, td').forEach(cell => {
          cells.push((cell.textContent || '').trim());
        });
        if (cells.length > 0) {
          rows.push(cells);
          isHeader.push(true);
        }
      });
    }
    
    // Process tbody
    const tbody = table.querySelector('tbody') || table;
    const bodyRows = tbody.querySelectorAll('tr');
    bodyRows.forEach(tr => {
      // Skip if this row is already processed in thead
      if (thead && thead.contains(tr)) return;
      
      const cells: string[] = [];
      tr.querySelectorAll('th, td').forEach(cell => {
        cells.push((cell.textContent || '').trim());
      });
      if (cells.length > 0) {
        rows.push(cells);
        isHeader.push(false);
      }
    });
    
    if (rows.length === 0) return y;
    
    // Calculate column widths (distribute evenly)
    const numColumns = Math.max(...rows.map(r => r.length));
    const columnWidth = maxWidth / numColumns;
    const cellPadding = 2; // mm
    const rowHeight = lineHeight + (cellPadding * 2);
    
    // Ensure we have space for at least one row, otherwise add a page
    if (y + rowHeight > pageHeight - bottomMargin) {
      doc.addPage();
      y = 20; // top margin
    }
    
    // Draw table
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const isHeaderRow = isHeader[i];
      
      // Check if we need a new page before drawing this row
      if (y + rowHeight > pageHeight - bottomMargin) {
        doc.addPage();
        y = 20; // top margin
      }
      
      // Draw cells in this row
      for (let j = 0; j < row.length; j++) {
        const cellX = x + (j * columnWidth);
        const cellText = row[j];
        
        // Draw cell border
        doc.setDrawColor(0, 0, 0);
        doc.setLineWidth(0.1);
        doc.rect(cellX, y, columnWidth, rowHeight);
        
        // Set text style for header or regular cell
        if (isHeaderRow) {
          doc.setFont("helvetica", "bold");
          doc.setFontSize(11);
        } else {
          doc.setFont("helvetica", "normal");
          doc.setFontSize(10);
        }
        
        // Draw cell text (centered vertically, with left padding)
        const textX = cellX + cellPadding;
        const textY = y + (rowHeight / 2) + (doc.getFontSize() * 0.3528 / 3); // Vertically centered
        const textMaxWidth = columnWidth - (cellPadding * 2);
        
        // Handle text wrapping within cell
        const wrappedLines = doc.splitTextToSize(cellText, textMaxWidth);
        
        // For now, just show first line if text is too long
        // (A more sophisticated version could increase row height)
        if (wrappedLines.length > 0) {
          const displayText = wrappedLines[0];
          doc.text(displayText, textX, textY);
        }
      }
      
      y += rowHeight;
    }
    
    return y;
  }

  // All the helper functions from the original implementation
  private static drawStyledTextBlock(
    doc: jsPDF,
    text: string,
    x: number,
    y: number,
    maxWidth: number,
    pageHeight: number,
    bottomMargin: number,
    style: TextStyle,
    lineHeight = 6
  ) {
    const safe = this.preserveWhitespace(text);
    if (!safe) return y;
    
    // Apply text style first
    this.applyTextStyle(doc, style);
    
    // Split text by actual line breaks first
    const manualLines = safe.split('\n');
    
    for (const manualLine of manualLines) {
      if (!manualLine && manualLines.length > 1) {
        // Empty line - add spacing
        y += lineHeight;
        continue;
      }
      
      // Handle background color if present
      if (style.backgroundColor && style.backgroundColor !== "transparent") {
        const bgColor = this.hexToRgb(style.backgroundColor);
        if (bgColor) {
          // Calculate text dimensions for background rectangle
          const textWidth = doc.getTextWidth(manualLine);
          const textHeight = style.fontSize * 0.3528; // Convert pt to mm
          
          // Save current fill color
          const currentFillColor = doc.getFillColor();
          
          // Draw background rectangle
          doc.setFillColor(bgColor.r, bgColor.g, bgColor.b);
          doc.rect(x - 1, y - textHeight + 1, Math.min(textWidth + 2, maxWidth), textHeight + 1, 'F');
          
          // Restore fill color
          doc.setFillColor(currentFillColor);
        }
      }
      
      // Split each manual line for word wrapping while preserving leading spaces
      const leadingSpaces = manualLine.match(/^\s*/)?.[0] || "";
      const trimmedLine = manualLine.trimStart();
      
      if (trimmedLine) {
        // Calculate indentation from leading spaces
        const spaceWidth = doc.getTextWidth(" ");
        const indentX = x + (leadingSpaces.length * spaceWidth);
        const adjustedMaxWidth = maxWidth - (leadingSpaces.length * spaceWidth);
        
        const wrappedLines = doc.splitTextToSize(trimmedLine, Math.max(adjustedMaxWidth, maxWidth * 0.3));
        
        for (const line of wrappedLines) {
          // page break if needed
          if (y + lineHeight > pageHeight - bottomMargin) {
            doc.addPage();
            y = 20; // top margin for new page (20mm)
          }
          
          // Draw the text
          doc.text(line, indentX, y);
          
          // Add text decorations (underline and strikethrough)
          if (style.textDecoration && style.textDecoration !== "none") {
            this.drawTextDecorations(doc, line, indentX, y, style);
          }
          
          y += lineHeight;
        }
      } else if (leadingSpaces) {
        // Line with only spaces - still add the line height
        y += lineHeight;
      }
    }
    
    return y;
  }

  private static drawTextDecorations(doc: jsPDF, text: string, x: number, y: number, style: TextStyle) {
    if (!style.textDecoration || style.textDecoration === "none") return;
    
    const textWidth = doc.getTextWidth(text);
    const fontSize = style.fontSize;
    const lineThickness = Math.max(0.1, fontSize * 0.05); // Line thickness based on font size
    
    // Save current draw color
    const currentDrawColor = doc.getDrawColor();
    
    // Set draw color to match text color
    const textColor = this.hexToRgb(style.color);
    if (textColor) {
      doc.setDrawColor(textColor.r, textColor.g, textColor.b);
    }
    
    // Set line width for decoration
    doc.setLineWidth(lineThickness);
    
    // Handle different text decorations
    if (style.textDecoration.includes("underline")) {
      // Draw underline slightly below the text baseline
      const underlineY = y + (fontSize * 0.1); // Adjust position relative to text baseline
      doc.line(x, underlineY, x + textWidth, underlineY);
    }
    
    if (style.textDecoration.includes("line-through") || style.textDecoration.includes("strikethrough")) {
      // Draw strikethrough through the middle of the text
      const strikethroughY = y - (fontSize * 0.15); // Adjust position to middle of text
      doc.line(x, strikethroughY, x + textWidth, strikethroughY);
    }
    
    if (style.textDecoration.includes("overline")) {
      // Draw overline above the text
      const overlineY = y - (fontSize * 0.4); // Adjust position above text
      doc.line(x, overlineY, x + textWidth, overlineY);
    }
    
    // Restore original draw color
    doc.setDrawColor(currentDrawColor);
    
    // Reset line width to default
    doc.setLineWidth(0.2);
  }

  private static preserveWhitespace(s: string) {
    if (!s) return "";
    
    // For PDF, we need to preserve the original text structure
    // Don't normalize whitespace - keep it as is for proper indentation
    return s;
  }

  private static ensureSpace(
    doc: jsPDF,
    y: number,
    needed: number,
    pageHeight: number,
    bottomMargin: number
  ) {
    if (y + needed > pageHeight - bottomMargin) {
      doc.addPage();
      return 20; // top margin (20mm)
    }
    return y;
  }

  private static async renderListItemInline(
    doc: jsPDF,
    li: Element,
    bullet: string,
    x: number,
    y: number,
    width: number,
    pageHeight: number,
    bottomMargin: number,
    style: TextStyle,
    lineHeight: number
  ): Promise<number> {
    let currentX = x;
    let bulletRendered = false;
    
    // Create a custom visit function that handles the bullet inline
    async function visitListItem(node: Node, currentStyle: TextStyle): Promise<void> {
      const type = node.nodeType;
      
      if (type === Node.TEXT_NODE) {
        const txt = PdfGenerationService.preserveWhitespace(node.nodeValue || "");
        if (txt) {
          // Preserve leading whitespace/indentation from the text content
          const leadingSpaces = txt.match(/^\s*/)?.[0] || "";
          const spaceIndent = leadingSpaces.length * doc.getTextWidth(" ");
          
          // Calculate the x position for this text, accounting for leading spaces
          const textX = currentX + spaceIndent;
          const trimmedText = txt.trimStart();
          
          let textToRender = trimmedText;
          if (!bulletRendered && trimmedText) {
            // Add bullet to the first non-empty text
            textToRender = bullet + trimmedText;
            bulletRendered = true;
          }
          
          if (textToRender) {
            y = PdfGenerationService.drawStyledTextBlock(doc, textToRender, textX, y, width - (textX - x), pageHeight, bottomMargin, currentStyle, lineHeight);
            
            // After rendering the first text with bullet, adjust x for subsequent content
            if (textToRender.startsWith(bullet)) {
              currentX = x + 6; // Indent subsequent content
            }
          }
        }
        return;
      }
      
      if (type !== Node.ELEMENT_NODE) return;
      
      const el = node as HTMLElement;
      const tag = el.tagName.toLowerCase();
      
      // Calculate new style for this element
      const newStyle = PdfGenerationService.mergeStyles(currentStyle, PdfGenerationService.getElementStyle(el));
      
      // Line breaks
      if (tag === "br") {
        y += lineHeight;
        return;
      }
      
      // For inline elements, process children with the merged style
      if (["span", "b", "i", "strong", "em", "code"].includes(tag)) {
        for (const c of Array.from(el.childNodes)) {
          await visitListItem(c, newStyle);
        }
        return;
      }
      
      // Special handling for links in list items
      if (tag === "a") {
        const href = el.getAttribute("href");
        const linkText = el.textContent || "";
        
        if (href && linkText.trim()) {
          const finalUrl = PdfGenerationService.resolveUrl(href);
          let textToRender = linkText;
          
          if (!bulletRendered) {
            textToRender = bullet + linkText;
            bulletRendered = true;
          }
          
          // Style links with blue color and underline
          const linkStyle = { ...newStyle, color: "#0066cc", textDecoration: "underline" };
          const startY = y;
          
          y = PdfGenerationService.drawStyledTextBlock(doc, textToRender, currentX, y, width - (currentX - x), pageHeight, bottomMargin, linkStyle, lineHeight);
          
          // Add clickable link area
          const textHeight = y - startY;
          const textWidth = Math.min(doc.getTextWidth(textToRender), width - (currentX - x));
          doc.link(currentX, startY - lineHeight + 2, textWidth, textHeight, { url: finalUrl });
          
          // After rendering the first text with bullet, adjust x for subsequent content
          if (textToRender.startsWith(bullet)) {
            currentX = x + 6; // Indent subsequent content
          }
        } else {
          // Link without href or text, process children normally
          for (const c of Array.from(el.childNodes)) {
            await visitListItem(c, newStyle);
          }
        }
        return;
      }
      
      // For other elements, treat as text with styling
      const elementText = PdfGenerationService.preserveWhitespace(el.textContent || "");
      if (elementText) {
        let textToRender = elementText;
        if (!bulletRendered) {
          textToRender = bullet + elementText;
          bulletRendered = true;
        }
        y = PdfGenerationService.drawStyledTextBlock(doc, textToRender, currentX, y, width - (currentX - x), pageHeight, bottomMargin, newStyle, lineHeight);
        
        // After rendering the first text with bullet, adjust x for subsequent content
        if (textToRender.startsWith(bullet)) {
          currentX = x + 6; // Indent subsequent content
        }
      }
    }
    
    // Process all child nodes of the list item
    for (const child of Array.from(li.childNodes)) {
      await visitListItem(child, style);
    }
    
    // If no content was processed, just render the bullet
    if (!bulletRendered) {
      y = PdfGenerationService.drawStyledTextBlock(doc, bullet, x, y, width, pageHeight, bottomMargin, style, lineHeight);
    }
    
    return y;
  }

  private static async fetchAsDataURL(url: string): Promise<string> {
    try {
      // Handle different types of URLs
      let fetchUrl = url;
      
      // If it's a relative URL, make it absolute
      if (url.startsWith('/')) {
        fetchUrl = window.location.origin + url;
      } else if (!url.startsWith('http://') && !url.startsWith('https://') && !url.startsWith('data:')) {
        // Relative URL without leading slash
        const basePath = window.location.origin + window.location.pathname;
        fetchUrl = basePath.substring(0, basePath.lastIndexOf('/')) + '/' + url;
      }
      
      // If it's already a data URL, return it directly
      if (url.startsWith('data:')) {
        return url;
      }
      
      // For Azure DevOps URLs, try with authentication first
      let response;
      try {
        const SDK = await import("azure-devops-extension-sdk");
        const token = await SDK.getAccessToken();
        response = await fetch(fetchUrl, { 
          headers: { 
            Authorization: `Bearer ${token}`,
            'Accept': 'image/*,*/*'
          } 
        });
      } catch (authError) {
        // If auth fails, try without authentication (for external images)
        response = await fetch(fetchUrl, {
          headers: {
            'Accept': 'image/*,*/*'
          }
        });
      }
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      
      const blob = await response.blob();
      
      // Verify it's actually an image
      if (!blob.type.startsWith('image/')) {
        throw new Error(`Invalid content type: ${blob.type}`);
      }
      
      return await this.blobToDataURL(blob);
    } catch (error) {
      console.warn('Failed to fetch image:', url, error);
      throw error;
    }
  }

  private static blobToDataURL(blob: Blob): Promise<string> {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.readAsDataURL(blob);
    });
  }

  private static measureImage(dataUrl: string): Promise<ImageDims> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
      img.onerror = reject;
      img.src = dataUrl;
    });
  }

  private static getElementStyle(element: HTMLElement): Partial<TextStyle> {
    const computedStyle = window.getComputedStyle(element);
    const style: Partial<TextStyle> = {};

    // Font weight
    const fontWeight = computedStyle.fontWeight;
    if (fontWeight === "bold" || parseInt(fontWeight) >= 600) {
      style.fontWeight = "bold";
    }

    // Font style
    if (computedStyle.fontStyle === "italic") {
      style.fontStyle = "italic";
    }

    // Text Color - improved detection
    const color = computedStyle.color;
    if (color) {
      const hexColor = this.rgbToHex(color);
      if (hexColor && hexColor !== "#000000") {
        style.color = hexColor;
      }
    }

    // Background Color
    const backgroundColor = computedStyle.backgroundColor;
    if (backgroundColor && backgroundColor !== "rgba(0, 0, 0, 0)" && backgroundColor !== "transparent") {
      const hexBgColor = this.rgbToHex(backgroundColor);
      if (hexBgColor && hexBgColor !== "#ffffff" && hexBgColor !== "#000000") {
        style.backgroundColor = hexBgColor;
      }
    }

    // Font size
    const fontSize = computedStyle.fontSize;
    if (fontSize) {
      const sizeInPx = parseFloat(fontSize);
      style.fontSize = Math.round(sizeInPx * 0.75); // Convert px to pt approximately
    }

    // Text decoration - improved detection
    const textDecoration = computedStyle.textDecoration;
    if (textDecoration && textDecoration !== "none") {
      style.textDecoration = textDecoration;
    }

    // Handle specific HTML tags for text decorations
    const tagName = element.tagName.toLowerCase();
    if (tagName === "strong" || tagName === "b") {
      style.fontWeight = "bold";
    }
    if (tagName === "em" || tagName === "i") {
      style.fontStyle = "italic";
    }
    if (tagName === "u") {
      style.textDecoration = "underline";
    }
    if (tagName === "s" || tagName === "strike" || tagName === "del") {
      style.textDecoration = "line-through";
    }

    // Handle span elements with inline styles
    const inlineStyle = element.style;
    if (inlineStyle.color) {
      style.color = this.rgbToHex(inlineStyle.color);
    }
    if (inlineStyle.backgroundColor) {
      style.backgroundColor = this.rgbToHex(inlineStyle.backgroundColor);
    }
    if (inlineStyle.fontWeight === "bold" || parseInt(inlineStyle.fontWeight) >= 600) {
      style.fontWeight = "bold";
    }
    if (inlineStyle.fontStyle === "italic") {
      style.fontStyle = "italic";
    }
    if (inlineStyle.textDecoration && inlineStyle.textDecoration !== "none") {
      style.textDecoration = inlineStyle.textDecoration;
    }

    // Check for CSS classes commonly used for text decorations
    const classList = element.classList;
    if (classList.contains("underline") || classList.contains("text-underline")) {
      style.textDecoration = "underline";
    }
    if (classList.contains("strikethrough") || classList.contains("line-through") || classList.contains("text-strikethrough")) {
      style.textDecoration = "line-through";
    }

    return style;
  }

  private static mergeStyles(baseStyle: TextStyle, newStyle: Partial<TextStyle>): TextStyle {
    return {
      fontWeight: newStyle.fontWeight || baseStyle.fontWeight,
      fontStyle: newStyle.fontStyle || baseStyle.fontStyle,
      color: newStyle.color || baseStyle.color,
      backgroundColor: newStyle.backgroundColor || baseStyle.backgroundColor,
      fontSize: newStyle.fontSize || baseStyle.fontSize,
      textDecoration: newStyle.textDecoration || baseStyle.textDecoration,
    };
  }

  private static applyTextStyle(doc: jsPDF, style: TextStyle) {
    // Set font size
    doc.setFontSize(style.fontSize);
    
    // Set font style (normal, bold, italic, bolditalic)
    let fontStyle = "normal";
    if (style.fontWeight === "bold" && style.fontStyle === "italic") {
      fontStyle = "bolditalic";
    } else if (style.fontWeight === "bold") {
      fontStyle = "bold";
    } else if (style.fontStyle === "italic") {
      fontStyle = "italic";
    }
    
    // Available fonts in jsPDF: helvetica, times, courier
    const pdfFont = "helvetica";
    doc.setFont(pdfFont, fontStyle);
    
    // Set text color
    const color = this.hexToRgb(style.color);
    if (color) {
      doc.setTextColor(color.r, color.g, color.b);
    } else {
      doc.setTextColor(0, 0, 0); // default black
    }
    // Note: Background color will be handled separately in drawTextBlock function
    // as jsPDF doesn't have direct text background support
  }

  private static rgbToHex(rgb: string): string {
    if (!rgb) return "#000000";
    
    // If already hex, return as is
    if (rgb.startsWith("#")) {
      return rgb.length === 7 ? rgb : "#000000";
    }
    
    // Handle rgb(r, g, b) format
    const rgbMatch = rgb.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
    if (rgbMatch) {
      const r = parseInt(rgbMatch[1]);
      const g = parseInt(rgbMatch[2]);
      const b = parseInt(rgbMatch[3]);
      return "#" + [r, g, b].map(x => {
        const hex = x.toString(16);
        return hex.length === 1 ? "0" + hex : hex;
      }).join("");
    }
    
    // Handle rgba(r, g, b, a) format
    const rgbaMatch = rgb.match(/rgba\((\d+),\s*(\d+),\s*(\d+),\s*[\d.]+\)/);
    if (rgbaMatch) {
      const r = parseInt(rgbaMatch[1]);
      const g = parseInt(rgbaMatch[2]);
      const b = parseInt(rgbaMatch[3]);
      return "#" + [r, g, b].map(x => {
        const hex = x.toString(16);
        return hex.length === 1 ? "0" + hex : hex;
      }).join("");
    }

    // Handle named colors (basic ones)
    const namedColors: { [key: string]: string } = {
      "red": "#ff0000",
      "green": "#008000",
      "blue": "#0000ff",
      "yellow": "#ffff00",
      "orange": "#ffa500",
      "purple": "#800080",
      "pink": "#ffc0cb",
      "brown": "#a52a2a",
      "gray": "#808080",
      "grey": "#808080",
      "white": "#ffffff",
      "black": "#000000"
    };
    
    const lowerRgb = rgb.toLowerCase();
    if (namedColors[lowerRgb]) {
      return namedColors[lowerRgb];
    }

    // Default to black if can't parse
    return "#000000";
  }

  private static hexToRgb(hex: string): { r: number; g: number; b: number } | null {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? {
      r: parseInt(result[1], 16),
      g: parseInt(result[2], 16),
      b: parseInt(result[3], 16)
    } : { r: 0, g: 0, b: 0 };
  }

  private static resolveUrl(href: string): string {
    // If already absolute URL, return as is
    if (href.startsWith('http://') || href.startsWith('https://')) {
      return href;
    }
    
    // If it's a relative URL starting with /, prepend the Azure DevOps base URL
    if (href.startsWith('/')) {
      const currentUrl = window.location.origin;
      return currentUrl + href;
    }
    
    // If it's a relative URL, construct based on current page
    if (!href.startsWith('#') && !href.startsWith('mailto:')) {
      const currentUrl = window.location.origin + window.location.pathname;
      const basePath = currentUrl.substring(0, currentUrl.lastIndexOf('/'));
      return basePath + '/' + href;
    }
    
    // For other cases (anchors, mailto, etc.), return as is
    return href;
  }

  /**
   * Converts markdown image syntax to HTML img tags
   * Handles: ![alt text](image_url) -> <img src="image_url" alt="alt text" />
   * Also handles common Azure DevOps image patterns
   */
  private static convertMarkdownImagesToHtml(text: string): string {
    if (!text) return text;
    
    let convertedText = text;
    
    // Regex to match markdown image syntax: ![alt text](image_url)
    // This handles optional alt text and captures the URL
    const markdownImageRegex = /!\[([^\]]*)\]\(([^)]+)\)/g;
    
    convertedText = convertedText.replace(markdownImageRegex, (match, altText, imageUrl) => {
      // Clean up the alt text and URL
      const cleanAltText = (altText || '').trim();
      const cleanImageUrl = imageUrl.trim();
      
      // Convert to HTML img tag
      const altAttribute = cleanAltText ? ` alt="${cleanAltText.replace(/"/g, '&quot;')}"` : '';
      return `<img src="${cleanImageUrl}"${altAttribute} />`;
    });
    
    // Also handle some Azure DevOps specific patterns that might not be in standard markdown
    // Pattern: [Image](url) (without the ! prefix)
    const linkImageRegex = /\[Image\]\(([^)]+)\)/g;
    convertedText = convertedText.replace(linkImageRegex, (match, imageUrl) => {
      const cleanImageUrl = imageUrl.trim();
      return `<img src="${cleanImageUrl}" alt="Image" />`;
    });
    
    // Pattern: [ImgGIF.gif](url), [ImgJPG.jpg](url), etc.
    const fileExtensionImageRegex = /\[(Img[A-Z]+\.[a-z]+)\]\(([^)]+)\)/g;
    convertedText = convertedText.replace(fileExtensionImageRegex, (match, fileName, imageUrl) => {
      const cleanImageUrl = imageUrl.trim();
      const cleanFileName = fileName.trim();
      return `<img src="${cleanImageUrl}" alt="${cleanFileName}" />`;
    });
    
    // Convert line breaks to <br> tags for better formatting
    convertedText = convertedText.replace(/\n/g, '<br>');
    
    return convertedText;
  }
}

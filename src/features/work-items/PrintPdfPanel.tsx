import React from "react";
import { jsPDF } from "jspdf";
import * as SDK from "azure-devops-extension-sdk";
import { getWorkItemFields, getCurrentWorkItemId } from "../../common/api";
import { IWorkItemFormService, WorkItemTrackingServiceIds, WorkItemField } from "azure-devops-extension-api/WorkItemTracking";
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
export const PrintPdfPanel: React.FC = () => {
  const handlePrint = async () => {
    console.log("🚀 PDF Print Started");
    console.log("📋 jsPDF version:", require('jspdf/package.json').version);
    
    // Analyze what fonts Azure DevOps is using
    console.log("🔍 Analyzing Azure DevOps fonts...");
    const bodyStyle = window.getComputedStyle(document.body);
    console.log("🌐 Page body font:", bodyStyle.fontFamily);
    console.log("🌐 Page body font size:", bodyStyle.fontSize);
    
    // Check common Azure DevOps elements for description field specifically
    const descriptionElements = document.querySelectorAll(
      '[aria-label*="Description"], ' +
      '.work-item-form-description, ' +
      '.ms-TextField-description, ' +
      '.work-item-description, ' +
      '.witform-description, ' +
      'textarea[name*="description"], ' +
      'div[contenteditable="true"]'
    );
    
    console.log("🔍 Found", descriptionElements.length, "potential description elements");
    
    if (descriptionElements.length > 0) {
      descriptionElements.forEach((el, index) => {
        const elementStyle = window.getComputedStyle(el);
        console.log(`📝 Description element ${index + 1}:`, {
          fontFamily: elementStyle.fontFamily,
          fontSize: elementStyle.fontSize,
          fontWeight: elementStyle.fontWeight,
          element: el.tagName,
          className: el.className,
          ariaLabel: el.getAttribute('aria-label')
        });
      });
    }
    
    // Check common Azure DevOps form elements
    const workItemElements = document.querySelectorAll(
      '.work-item-form, ' +
      '[class*="work-item"], ' +
      '.ms-TextField, ' +
      'input, ' +
      'textarea, ' +
      '.fabric-TextField, ' +
      '.ms-TextField-field'
    );
    
    console.log("🔍 Found", workItemElements.length, "work item form elements");
    
    if (workItemElements.length > 0) {
      // Sample a few different elements to see font variations
      const sampleElements = Array.from(workItemElements).slice(0, 5);
      sampleElements.forEach((el, index) => {
        const elementStyle = window.getComputedStyle(el);
        console.log(`📝 Work item element ${index + 1}:`, {
          fontFamily: elementStyle.fontFamily,
          fontSize: elementStyle.fontSize,
          fontWeight: elementStyle.fontWeight,
          element: el.tagName,
          className: el.className
        });
      });
    }
    
    // Check for Microsoft-specific CSS classes that might indicate font usage
    const microsoftElements = document.querySelectorAll(
      '[class*="ms-"], ' +
      '[class*="fabric-"], ' +
      '[class*="office-"], ' +
      '[class*="fluent-"]'
    );
    
    if (microsoftElements.length > 0) {
      console.log("� Found", microsoftElements.length, "Microsoft UI elements");
      const sampleMs = Array.from(microsoftElements).slice(0, 3);
      sampleMs.forEach((el, index) => {
        const elementStyle = window.getComputedStyle(el);
        console.log(`🏢 Microsoft UI element ${index + 1}:`, {
          fontFamily: elementStyle.fontFamily,
          fontSize: elementStyle.fontSize,
          element: el.tagName,
          className: el.className
        });
      });
    }
    
    // Extract the primary font from Azure DevOps
    let azureDevOpsFont = bodyStyle.fontFamily;
    if (workItemElements.length > 0) {
      const workItemStyle = window.getComputedStyle(workItemElements[0]);
      azureDevOpsFont = workItemStyle.fontFamily;
    }
    
    console.log("🎯 PRIMARY AZURE DEVOPS FONT:", azureDevOpsFont);
    
    // Parse the font family to get the first font
    const primaryFont = azureDevOpsFont.split(',')[0].replace(/['"]/g, '').trim();
    console.log("🎯 EXTRACTED PRIMARY FONT:", primaryFont);
    
    // Compare with PDF font
    console.log("� FONT COMPARISON:");
    console.log("  Azure DevOps uses:", primaryFont);
    console.log("  PDF currently uses: Helvetica");
    
    console.log("  FONTS MATCH:", primaryFont.toLowerCase().includes('helvetica') ? "✅ YES" : "❌ NO");
    
    if (!primaryFont.toLowerCase().includes('helvetica')) {
      console.log("💡 RECOMMENDATION: Consider changing PDF font to match Azure DevOps");
    }
    
    await SDK.ready();
    console.log("✅ Azure DevOps SDK ready");
    
    const workItemId = await getCurrentWorkItemId();
    console.log("🏷️ Work Item ID:", workItemId);
    
    // First, let's get all available fields for this work item
    console.log("🔍 Fetching all available work item fields...");
    
    let fields: { [key: string]: any } = {};
    
    try {
      const workItemFormService = await SDK.getService<IWorkItemFormService>(WorkItemTrackingServiceIds.WorkItemFormService);
      
      // Get field definitions to see all possible fields (including empty ones)
      const fieldDefinitions = await workItemFormService.getFields();
      console.log("📚 All field definitions:");
      console.log("📊 Total number of field definitions:", fieldDefinitions.length);
      
      // Separate system and custom fields
      const systemFields: string[] = [];
      const customFields: string[] = [];
      
      fieldDefinitions.forEach((field: WorkItemField) => {
        console.log(`📝 Field: ${field.referenceName} | Name: ${field.name} | Type: ${field.type} | ReadOnly: ${field.readOnly}`);
        
        if (field.referenceName.startsWith('System.') || field.referenceName.startsWith('Microsoft.')) {
          systemFields.push(field.referenceName);
        } else {
          customFields.push(field.referenceName);
        }
      });
      
      console.log("🏢 SYSTEM FIELDS:", systemFields);
      console.log("📊 Total system fields:", systemFields.length);
      
      console.log("🔧 CUSTOM FIELDS:", customFields);
      console.log("📊 Total custom fields:", customFields.length);
      
      // Get all field reference names to fetch their values
      const allFieldNames = fieldDefinitions.map(field => field.referenceName);
      console.log("🔄 Fetching values for all fields...");
      
      // Get all field values
      const allFieldValues = await workItemFormService.getFieldValues(allFieldNames);
      console.log("📋 All field values found:", Object.keys(allFieldValues));
      console.log("📊 Total number of fields with values:", Object.keys(allFieldValues).length);
      
      // Log fields that have actual values
      Object.keys(allFieldValues).forEach(fieldName => {
        const value = allFieldValues[fieldName];
        if (value !== null && value !== undefined && value !== "") {
          console.log(`💾 ${fieldName}: ${typeof value === 'object' ? JSON.stringify(value) : value}`);
        }
      });
      
      // Now get the specific fields we need for the PDF
      fields = await getWorkItemFields([
        "System.Title",
        "System.State",
        "System.Description"
      ]);
      console.log("📝 Fields retrieved for PDF:", Object.keys(fields));
      
    } catch (error) {
      console.error("❌ Error fetching field information:", error);
      
      // Fallback to original approach
      fields = await getWorkItemFields([
        "System.Title",
        "System.State",
        "System.Description"
      ]);
      console.log("📝 Fields retrieved (fallback):", Object.keys(fields));
    }
    console.log("📄 Creating PDF document");
    const doc = new jsPDF({ unit: "mm", format: "a4" });
    const margin = { l: 15, r: 15, t: 15, b: 18 };
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const contentWidth = pageWidth - margin.l - margin.r;
    console.log("📏 PDF dimensions:", { pageWidth, pageHeight, contentWidth });
    // Header
    console.log("📝 Adding PDF header");
    let cursorY = margin.t;
    doc.setFontSize(18);
    doc.text(`Work Item #${workItemId}`, margin.l, cursorY);
    cursorY += 8;
    doc.setFontSize(12);
    cursorY = drawTextBlock(doc, `Title: ${fields["System.Title"] || ""}`, margin.l, cursorY, contentWidth, pageHeight, margin.b);
    cursorY = drawTextBlock(doc, `State: ${fields["System.State"] || ""}`, margin.l, cursorY, contentWidth, pageHeight, margin.b);
    cursorY = drawTextBlock(doc, `Description:`, margin.l, cursorY, contentWidth, pageHeight, margin.b);
    cursorY += 2;
    // ---- Render the HTML description in-order (text + images) ----
    console.log("🔍 Processing HTML description");
    const root = document.createElement("div");
    const descriptionHtml = fields["System.Description"] || "";
    root.innerHTML = descriptionHtml;
    console.log("📝 Description HTML length:", descriptionHtml.length);
    console.log("📝 Description HTML content:", descriptionHtml);
    console.log("📝 Root element text content:", root.textContent);
    
    const defaultStyle: TextStyle = {
      fontWeight: "normal",
      fontStyle: "normal",
      color: "#000000",
      backgroundColor: "transparent",
      fontSize: 12,
      textDecoration: "none"
    };
    console.log("🎨 Default PDF font style:", defaultStyle);
    cursorY = await renderFlow(doc, root, {
      x: margin.l,
      y: cursorY,
      width: contentWidth,
      pageHeight,
      bottomMargin: margin.b,
      lineHeight: 6,
      style: defaultStyle
    });
    
    console.log("💾 Saving PDF as:", `WorkItem_${workItemId}.pdf`);
    doc.save(`WorkItem_${workItemId}.pdf`);
    console.log("✅ PDF Print Completed Successfully");
  };
  return (
    <div style={{ padding: 10 }}>
      <button
        onClick={handlePrint}
        style={{
          backgroundColor: "#0078d4",
          color: "#fff",
          padding: "8px 16px",
          border: "none",
          borderRadius: 4,
          cursor: "pointer"
        }}
      >
        Print PDF
      </button>
    </div>
  );
};
/* ------------------------ helpers ------------------------ */
function drawTextBlock(
  doc: jsPDF,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  pageHeight: number,
  bottomMargin: number,
  lineHeight = 6
) {
  const safe = preserveWhitespace(text);
  if (!safe) return y;
  
  // Split text by actual line breaks first
  const manualLines = safe.split('\n');
  
  for (const manualLine of manualLines) {
    if (!manualLine && manualLines.length > 1) {
      // Empty line - add spacing
      y += lineHeight;
      continue;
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
          y = 15; // top margin for new page
        }
        doc.text(line, indentX, y);
        y += lineHeight;
      }
    } else if (leadingSpaces) {
      // Line with only spaces - still add the line height
      y += lineHeight;
    }
  }
  
  return y;
}
function drawStyledTextBlock(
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
  const safe = preserveWhitespace(text);
  if (!safe) return y;
  
  // Apply text style first
  applyTextStyle(doc, style);
  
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
      const bgColor = hexToRgb(style.backgroundColor);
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
          y = 15; // top margin for new page
        }
        doc.text(line, indentX, y);
        y += lineHeight;
      }
    } else if (leadingSpaces) {
      // Line with only spaces - still add the line height
      y += lineHeight;
    }
  }
  
  return y;
}
function normalizeWhitespace(s: string) {
  return (s || "").replace(/\s+/g, " ").trim();
}

function preserveWhitespace(s: string) {
  if (!s) return "";
  
  // For PDF, we need to preserve the original text structure
  // Don't normalize whitespace - keep it as is for proper indentation
  return s;
}
async function renderFlow(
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
      const txt = preserveWhitespace(n.nodeValue || "");
      if (txt.trim()) {
        console.log("🔍 Text node content:", JSON.stringify(txt));
        console.log("🔍 Text node indent level:", indentLevel);
        
        // Calculate indent based on level and spaces in the text
        const baseIndent = indentLevel * 8; // 8mm per indent level
        const leadingSpaces = txt.match(/^\s*/)?.[0] || "";
        const spaceIndent = leadingSpaces.length * 2; // 2mm per space character
        const totalIndent = baseIndent + spaceIndent;
        
        console.log("🔍 Leading spaces count:", leadingSpaces.length);
        console.log("🔍 Total indent:", totalIndent);
        
        const indentedX = x + totalIndent;
        const adjustedWidth = width - totalIndent;
        
        // Use styled text block with current style and indentation
        y = drawStyledTextBlock(doc, txt.trim(), indentedX, y, Math.max(adjustedWidth, width * 0.3), pageHeight, bottomMargin, currentStyle, lineHeight);
      }
      return;
    }
    if (type !== Node.ELEMENT_NODE) return;
    const el = n as HTMLElement;
    const tag = el.tagName.toLowerCase();
    
    // Calculate new style for this element
    const newStyle = mergeStyles(currentStyle, getElementStyle(el));
    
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
      y = ensureSpace(doc, y, 2, pageHeight, bottomMargin);
      doc.setDrawColor(0, 0, 0);
      doc.line(x, y, x + width, y);
      y += lineHeight;
      return;
    }
    // Images (draw at current flow position)
    if (tag === "img") {
      const src = el.getAttribute("src");
      if (!src) return;
      try {
        const base64 = await fetchAsDataURL(src);
        const dims = await measureImage(base64);
        const ratio = dims.width / dims.height;
        // target width fits content; keep aspect
        let targetW = Math.min(width, dims.width * 0.264583); // px->mm approx
        let targetH = targetW / ratio;
        // page break if image doesn't fit
        if (y + targetH > pageHeight - bottomMargin) {
          doc.addPage();
          y = 15;
        }
        const imgType = base64.startsWith("data:image/jpeg") ? "JPEG" : "PNG";
        doc.addImage(base64, imgType as any, x + (elementIndent * 8), y, targetW, targetH);
        y += targetH + 2; // small gap after image
      } catch (e) {
        // If fetch fails, skip image but keep flow
        const indentedX = x + (elementIndent * 8);
        const adjustedWidth = width - (elementIndent * 8);
        y = drawStyledTextBlock(doc, "[image unavailable]", indentedX, y, adjustedWidth, pageHeight, bottomMargin, newStyle, lineHeight);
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
          
          y = drawStyledTextBlock(doc, line.trimStart(), preIndentX, y, Math.max(adjustedWidth, width * 0.3), pageHeight, bottomMargin, newStyle, lineHeight);
        } else {
          y += lineHeight; // Empty line
        }
      }
      y += 2;
      return;
    }
    
    // Paragraph-like blocks: p, div, blockquote
    if (["p", "div", "blockquote"].includes(tag)) {
      y += 0.5;
      // Increase indent for blockquotes
      const blockIndent = tag === "blockquote" ? elementIndent + 1 : elementIndent;
      for (const c of Array.from(el.childNodes)) await visit(c, newStyle, blockIndent);
      y += 2;
      return;
    }
    // Lists
    if (tag === "ul" || tag === "ol") {
      let index = 1;
      for (const li of Array.from(el.children)) {
        const bullet = tag === "ol" ? `${index++}. ` : "• ";
        
        // Special handling for list items with increased indentation
        const listIndentX = x + (elementIndent * 8);
        const listWidth = width - (elementIndent * 8);
        const listItemContent = await renderListItemInline(doc, li, bullet, listIndentX, y, listWidth, pageHeight, bottomMargin, newStyle, lineHeight);
        y = listItemContent;
        y += 2;
      }
      return;
    }
    // Inline containers (span, a, b, i, strong, em, code)
    // Apply styling and continue with children
    for (const c of Array.from(el.childNodes)) await visit(c, newStyle, elementIndent);
  }
  await visit(node, ctx.style, 0);
  return y;
}

async function renderListItemInline(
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
      const txt = preserveWhitespace(node.nodeValue || "");
      if (txt) {
        let textToRender = txt;
        if (!bulletRendered) {
          textToRender = bullet + txt;
          bulletRendered = true;
        }
        y = drawStyledTextBlock(doc, textToRender, currentX, y, width - (currentX - x), pageHeight, bottomMargin, currentStyle, lineHeight);
        
        // After rendering the first text with bullet, adjust x for subsequent content
        if (textToRender.startsWith(bullet)) {
          currentX = x + 6; // Indent subsequent content
        }
      }
      return;
    }
    
    if (type !== Node.ELEMENT_NODE) return;
    
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    
    // Calculate new style for this element
    const newStyle = mergeStyles(currentStyle, getElementStyle(el));
    
    // Line breaks
    if (tag === "br") {
      y += lineHeight;
      return;
    }
    
    // For inline elements, process children with the merged style
    if (["span", "a", "b", "i", "strong", "em", "code"].includes(tag)) {
      for (const c of Array.from(el.childNodes)) {
        await visitListItem(c, newStyle);
      }
      return;
    }
    
    // For other elements, treat as text with styling
    const elementText = preserveWhitespace(el.textContent || "");
    if (elementText) {
      let textToRender = elementText;
      if (!bulletRendered) {
        textToRender = bullet + elementText;
        bulletRendered = true;
      }
      y = drawStyledTextBlock(doc, textToRender, currentX, y, width - (currentX - x), pageHeight, bottomMargin, newStyle, lineHeight);
      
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
    y = drawStyledTextBlock(doc, bullet, x, y, width, pageHeight, bottomMargin, style, lineHeight);
  }
  
  return y;
}



function ensureSpace(
  doc: jsPDF,
  y: number,
  needed: number,
  pageHeight: number,
  bottomMargin: number
) {
  if (y + needed > pageHeight - bottomMargin) {
    doc.addPage();
    return 15; // top margin
  }
  return y;
}
async function fetchAsDataURL(url: string): Promise<string> {
  const token = await SDK.getAccessToken();
  const resp = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  const blob = await resp.blob();
  return await blobToDataURL(blob);
}
function blobToDataURL(blob: Blob): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.readAsDataURL(blob);
  });
}
function measureImage(dataUrl: string): Promise<ImageDims> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = reject;
    img.src = dataUrl;
  });
}
function getElementStyle(element: HTMLElement): Partial<TextStyle> {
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
    const hexColor = rgbToHex(color);
    if (hexColor && hexColor !== "#000000") {
      style.color = hexColor;
    }
  }
  // Background Color
  const backgroundColor = computedStyle.backgroundColor;
  if (backgroundColor && backgroundColor !== "rgba(0, 0, 0, 0)" && backgroundColor !== "transparent") {
    const hexBgColor = rgbToHex(backgroundColor);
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
  // Text decoration
  const textDecoration = computedStyle.textDecoration;
  if (textDecoration && textDecoration !== "none") {
    style.textDecoration = textDecoration;
  }
  // Handle specific HTML tags
  const tagName = element.tagName.toLowerCase();
  if (tagName === "strong" || tagName === "b") {
    style.fontWeight = "bold";
  }
  if (tagName === "em" || tagName === "i") {
    style.fontStyle = "italic";
  }
  // Handle span elements with inline styles
  const inlineStyle = element.style;
  if (inlineStyle.color) {
    style.color = rgbToHex(inlineStyle.color);
  }
  if (inlineStyle.backgroundColor) {
    style.backgroundColor = rgbToHex(inlineStyle.backgroundColor);
  }
  if (inlineStyle.fontWeight === "bold" || parseInt(inlineStyle.fontWeight) >= 600) {
    style.fontWeight = "bold";
  }
  if (inlineStyle.fontStyle === "italic") {
    style.fontStyle = "italic";
  }
  return style;
}
function mergeStyles(baseStyle: TextStyle, newStyle: Partial<TextStyle>): TextStyle {
  return {
    fontWeight: newStyle.fontWeight || baseStyle.fontWeight,
    fontStyle: newStyle.fontStyle || baseStyle.fontStyle,
    color: newStyle.color || baseStyle.color,
    backgroundColor: newStyle.backgroundColor || baseStyle.backgroundColor,
    fontSize: newStyle.fontSize || baseStyle.fontSize,
    textDecoration: newStyle.textDecoration || baseStyle.textDecoration,
  };
}
function applyTextStyle(doc: jsPDF, style: TextStyle) {
  console.log("🎨 Applying text style:", style);
  
  // Set font size
  doc.setFontSize(style.fontSize);
  console.log("📐 Set PDF font size to:", style.fontSize);
  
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
  console.log("🔤 Set PDF font to:", pdfFont, fontStyle);
  
  // Font comparison info
  console.log("📊 FONT USAGE SUMMARY:");
  console.log("  📄 PDF Font Family:", pdfFont);
  console.log("  📄 PDF Font Style:", fontStyle);
  console.log("  📄 PDF Font Size:", style.fontSize + "pt");
  console.log("  🌐 Azure DevOps likely uses different font family than PDF");
  
  // Set text color
  const color = hexToRgb(style.color);
  if (color) {
    doc.setTextColor(color.r, color.g, color.b);
    console.log("🎨 Set PDF text color to:", color);
  } else {
    doc.setTextColor(0, 0, 0); // default black
    console.log("🎨 Set PDF text color to: black (default)");
  }
  // Note: Background color will be handled separately in drawTextBlock function
  // as jsPDF doesn't have direct text background support
}
function rgbToHex(rgb: string): string {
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
function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result ? {
    r: parseInt(result[1], 16),
    g: parseInt(result[2], 16),
    b: parseInt(result[3], 16)
  } : { r: 0, g: 0, b: 0 };
}

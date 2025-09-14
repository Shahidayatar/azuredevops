// debugging and comment removed 
import React from "react";
import { jsPDF } from "jspdf";
import * as SDK from "azure-devops-extension-sdk";
import { getWorkItemFields, getCurrentWorkItemId, getCurrentProjectName, getOrganizationName } from "../../common/api";
import { generatePdfFilename } from "../../common/utils";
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
    await SDK.ready();
    const workItemId = await getCurrentWorkItemId();
    
    let fields: { [key: string]: any } = {};
    let projectName = "";
    let organizationName = "";
    
    try {
      // Get project information, organization name, and work item fields
      projectName = await getCurrentProjectName();
      organizationName = await getOrganizationName();
      
      fields = await getWorkItemFields([
        "System.Title",
        "System.State",
        "System.Description"
      ]);
      
    } catch (error) {
      // Fallback to original approach
      fields = await getWorkItemFields([
        "System.Title",
        "System.State",
        "System.Description"
      ]);
      projectName = "unknown";
      organizationName = "unknown";
    }

    // Fixed page layout: A4 size, Portrait, 20mm margins from all sides
    const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
    const margin = { l: 20, r: 20, t: 20, b: 20 };
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const contentWidth = pageWidth - margin.l - margin.r;

    // Header with clickable Work Item ID
    let cursorY = margin.t;
    doc.setFontSize(18);
    
    // Create the Work Item ID text
    const workItemText = `Work Item #${workItemId}`;
    
    // Get text dimensions for link area
    const textWidth = doc.getTextWidth(workItemText);
    const textHeight = 6; // approximate text height in mm
    
    // Construct the Azure DevOps work item URL
    // Format: https://dev.azure.com/{organization}/{project}/_workitems/edit/{id}/
    const encodedProjectName = encodeURIComponent(projectName);
    const workItemUrl = `https://dev.azure.com/${organizationName}/${encodedProjectName}/_workitems/edit/${workItemId}/`;
    
    // Debug: Log the constructed URL
    console.log('Constructed Work Item URL:', workItemUrl);
    console.log('Organization:', organizationName);
    console.log('Project:', projectName);
    console.log('Work Item ID:', workItemId);
    
    // Add the text with a link
    doc.textWithLink(workItemText, margin.l, cursorY, { url: workItemUrl });
    
    // Add visual indication that it's a link (underline)
    doc.setDrawColor(0, 0, 255); // Blue color for the underline
    doc.setLineWidth(0.2);
    doc.line(margin.l, cursorY + 1, margin.l + textWidth, cursorY + 1);
    doc.setDrawColor(0, 0, 0); // Reset to black
    
    cursorY += 8;

    doc.setFontSize(12);
    cursorY = drawTextBlock(doc, `Title: ${fields["System.Title"] || ""}`, margin.l, cursorY, contentWidth, pageHeight, margin.b);
    cursorY = drawTextBlock(doc, `State: ${fields["System.State"] || ""}`, margin.l, cursorY, contentWidth, pageHeight, margin.b);
    cursorY = drawTextBlock(doc, `Description:`, margin.l, cursorY, contentWidth, pageHeight, margin.b);
    cursorY += 2;

    // ---- Convert markdown to HTML and render the description in-order (text + images) ----
    const root = document.createElement("div");
    const descriptionHtml = fields["System.Description"] || "";
    
    // Convert markdown image syntax to HTML img tags
    const htmlWithImages = convertMarkdownImagesToHtml(descriptionHtml);
    root.innerHTML = htmlWithImages;

    const defaultStyle: TextStyle = {
      fontWeight: "normal",
      fontStyle: "normal",
      color: "#000000",
      backgroundColor: "transparent",
      fontSize: 12,
      textDecoration: "none"
    };

    cursorY = await renderFlow(doc, root, {
      x: margin.l,
      y: cursorY,
      width: contentWidth,
      pageHeight,
      bottomMargin: margin.b,
      lineHeight: 6,
      style: defaultStyle
    });
    
    // Generate filename: projectname_workitemID_workItemName.pdf
    const workItemTitle = fields["System.Title"] || "untitled";
    const filename = generatePdfFilename(projectName, workItemId, workItemTitle);
    
    doc.save(filename);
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
          y = 20; // top margin for new page (20mm)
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
          y = 20; // top margin for new page (20mm)
        }
        
        // Draw the text
        doc.text(line, indentX, y);
        
        // Add text decorations (underline and strikethrough)
        if (style.textDecoration && style.textDecoration !== "none") {
          drawTextDecorations(doc, line, indentX, y, style);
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

function drawTextDecorations(doc: jsPDF, text: string, x: number, y: number, style: TextStyle) {
  if (!style.textDecoration || style.textDecoration === "none") return;
  
  const textWidth = doc.getTextWidth(text);
  const fontSize = style.fontSize;
  const lineThickness = Math.max(0.1, fontSize * 0.05); // Line thickness based on font size
  
  // Save current draw color
  const currentDrawColor = doc.getDrawColor();
  
  // Set draw color to match text color
  const textColor = hexToRgb(style.color);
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
        // Calculate indent based on level and spaces in the text
        const baseIndent = indentLevel * 8; // 8mm per indent level
        const leadingSpaces = txt.match(/^\s*/)?.[0] || "";
        const spaceIndent = leadingSpaces.length * 2; // 2mm per space character
        const totalIndent = baseIndent + spaceIndent;
        
        const indentedX = x + totalIndent;
        const adjustedWidth = width - totalIndent;
        
        // Use styled text block with current style and indentation
        y = drawStyledTextBlock(doc, txt.trim(), indentedX, y, Math.max(adjustedWidth, width * 0.3), pageHeight, bottomMargin, currentStyle, lineHeight);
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
      const alt = el.getAttribute("alt") || "";
      
      if (!src) {
        // No src attribute, show alt text if available
        if (alt) {
          const indentedX = x + (elementIndent * 8);
          const adjustedWidth = width - (elementIndent * 8);
          y = drawStyledTextBlock(doc, alt, indentedX, y, adjustedWidth, pageHeight, bottomMargin, newStyle, lineHeight);
        }
        return;
      }
      
      try {
        // Try to fetch and display the image
        const base64 = await fetchAsDataURL(src);
        const dims = await measureImage(base64);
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
            const finalUrl = resolveUrl(href);
            doc.link(imgX, y, targetW, targetH, { url: finalUrl });
            
            // Optional: Add a small visual indicator that this image is clickable
            // You can uncomment the lines below if you want a border around clickable images
            // doc.setDrawColor(0, 102, 204); // Blue color for link border
            // doc.setLineWidth(0.5);
            // doc.rect(imgX, y, targetW, targetH);
            // doc.setDrawColor(0, 0, 0); // Reset to black
            // doc.setLineWidth(0.2); // Reset line width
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
            const finalUrl = resolveUrl(href);
            const linkText = alt ? `${alt} (${finalUrl})` : `[Image not available] - Link: ${finalUrl}`;
            
            // Draw the text with underline to indicate it's a link
            const linkStyle = { ...newStyle, color: "#0066cc", textDecoration: "underline" };
            const startY = y;
            y = drawStyledTextBlock(doc, linkText, indentedX, y, adjustedWidth, pageHeight, bottomMargin, linkStyle, lineHeight);
            
            // Add clickable link area
            const textHeight = y - startY;
            const textWidth = Math.min(doc.getTextWidth(linkText), adjustedWidth);
            doc.link(indentedX, startY - lineHeight + 2, textWidth, textHeight, { url: finalUrl });
          } else {
            y = drawStyledTextBlock(doc, displayText, indentedX, y, adjustedWidth, pageHeight, bottomMargin, newStyle, lineHeight);
          }
        } else {
          y = drawStyledTextBlock(doc, displayText, indentedX, y, adjustedWidth, pageHeight, bottomMargin, newStyle, lineHeight);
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
    if (["span", "b", "i", "strong", "em", "code"].includes(tag)) {
      for (const c of Array.from(el.childNodes)) await visit(c, newStyle, elementIndent);
      return;
    }
    
    // Special handling for links
    if (tag === "a") {
      const href = el.getAttribute("href");
      const linkText = el.textContent || "";
      
      if (href && linkText.trim()) {
        const finalUrl = resolveUrl(href);
        const indentedX = x + (elementIndent * 8);
        const adjustedWidth = width - (elementIndent * 8);
        
        // Style links with blue color and underline
        const linkStyle = { ...newStyle, color: "#0066cc", textDecoration: "underline" };
        const startY = y;
        
        // Render the link text with special styling
        y = drawStyledTextBlock(doc, linkText, indentedX, y, adjustedWidth, pageHeight, bottomMargin, linkStyle, lineHeight);
        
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
    
    // Other inline elements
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
        const finalUrl = resolveUrl(href);
        let textToRender = linkText;
        
        if (!bulletRendered) {
          textToRender = bullet + linkText;
          bulletRendered = true;
        }
        
        // Style links with blue color and underline
        const linkStyle = { ...newStyle, color: "#0066cc", textDecoration: "underline" };
        const startY = y;
        
        y = drawStyledTextBlock(doc, textToRender, currentX, y, width - (currentX - x), pageHeight, bottomMargin, linkStyle, lineHeight);
        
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
    return 20; // top margin (20mm)
  }
  return y;
}

async function fetchAsDataURL(url: string): Promise<string> {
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
    
    return await blobToDataURL(blob);
  } catch (error) {
    console.warn('Failed to fetch image:', url, error);
    throw error;
  }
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
  const color = hexToRgb(style.color);
  if (color) {
    doc.setTextColor(color.r, color.g, color.b);
  } else {
    doc.setTextColor(0, 0, 0); // default black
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

function resolveUrl(href: string): string {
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
function convertMarkdownImagesToHtml(text: string): string {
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

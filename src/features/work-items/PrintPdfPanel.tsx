
import React from "react";
import { jsPDF } from "jspdf";
import * as SDK from "azure-devops-extension-sdk";
import { getWorkItemFields, getCurrentWorkItemId } from "../../common/api";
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
    const fields = await getWorkItemFields([
      "System.Title",
      "System.State",
      "System.Description"
    ]);
    const doc = new jsPDF({ unit: "mm", format: "a4" });
    const margin = { l: 15, r: 15, t: 15, b: 18 };
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const contentWidth = pageWidth - margin.l - margin.r;
    // Header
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
    const root = document.createElement("div");
    root.innerHTML = fields["System.Description"] || "";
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
    doc.save(`WorkItem_${workItemId}.pdf`);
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
  const safe = normalizeWhitespace(text);
  if (!safe) return y;
  const lines = doc.splitTextToSize(safe, maxWidth);
  for (const line of lines) {
    // page break if needed
    if (y + lineHeight > pageHeight - bottomMargin) {
      doc.addPage();
      y = 15; // top margin for new page
    }
    doc.text(line, x, y);
    y += lineHeight;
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
  const safe = normalizeWhitespace(text);
  if (!safe) return y;
  // Apply text style first
  applyTextStyle(doc, style);
  // Handle background color if present
  if (style.backgroundColor && style.backgroundColor !== "transparent") {
    const bgColor = hexToRgb(style.backgroundColor);
    if (bgColor) {
      // Calculate text dimensions for background rectangle
      const textWidth = doc.getTextWidth(safe);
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
  const lines = doc.splitTextToSize(safe, maxWidth);
  for (const line of lines) {
    // page break if needed
    if (y + lineHeight > pageHeight - bottomMargin) {
      doc.addPage();
      y = 15; // top margin for new page
    }
    doc.text(line, x, y);
    y += lineHeight;
  }
  return y;
}
function normalizeWhitespace(s: string) {
  return (s || "").replace(/\s+/g, " ").trim();
}
async function renderFlow(
  doc: jsPDF,
  node: Node,
  ctx: RenderContext
): Promise<number> {
  const { x, width, pageHeight, bottomMargin, lineHeight } = ctx;
  let y = ctx.y;
  // depth-first, in-order traversal
  async function visit(n: Node, currentStyle: TextStyle): Promise<void> {
    const type = n.nodeType;
    if (type === Node.TEXT_NODE) {
      const txt = normalizeWhitespace(n.nodeValue || "");
      if (txt) {
        // Use styled text block with current style
        y = drawStyledTextBlock(doc, txt, x, y, width, pageHeight, bottomMargin, currentStyle, lineHeight);
      }
      return;
    }
    if (type !== Node.ELEMENT_NODE) return;
    const el = n as HTMLElement;
    const tag = el.tagName.toLowerCase();
    // Calculate new style for this element
    const newStyle = mergeStyles(currentStyle, getElementStyle(el));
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
        doc.addImage(base64, imgType as any, x, y, targetW, targetH);
        y += targetH + 2; // small gap after image
      } catch (e) {
        // If fetch fails, skip image but keep flow
        y = drawStyledTextBlock(doc, "[image unavailable]", x, y, width, pageHeight, bottomMargin, newStyle, lineHeight);
      }
      return;
    }
    // Headings -> bigger font temporarily
    if (/^h[1-6]$/.test(tag)) {
      const level = Number(tag[1]);
      const sizeMap: Record<number, number> = { 1: 18, 2: 16, 3: 14, 4: 13, 5: 12, 6: 12 };
      const headingStyle = { ...newStyle, fontSize: sizeMap[level] || 14, fontWeight: "bold" };
      y += 2;
      for (const c of Array.from(el.childNodes)) await visit(c, headingStyle);
      y += 2;
      return;
    }
    // Paragraph-like blocks: p, div, blockquote
    if (["p", "div", "blockquote"].includes(tag)) {
      y += 0.5;
      for (const c of Array.from(el.childNodes)) await visit(c, newStyle);
      y += 2;
      return;
    }
    // Lists
    if (tag === "ul" || tag === "ol") {
      let index = 1;
      for (const li of Array.from(el.children)) {
        const bullet = tag === "ol" ? `${index++}. ` : "• ";
        y = drawStyledTextBlock(doc, bullet, x, y, width, pageHeight, bottomMargin, newStyle, lineHeight);
        // indent list item children
        const savedX = ctx.x;
        ctx.x = x + 6;
        for (const c of Array.from(li.childNodes)) await visit(c, newStyle);
        ctx.x = savedX;
        y += 2;
      }
      return;
    }
    // Inline containers (span, a, b, i, strong, em, code)
    // Apply styling and continue with children
    for (const c of Array.from(el.childNodes)) await visit(c, newStyle);
  }
  await visit(node, ctx.style);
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
  
  doc.setFont("helvetica", fontStyle);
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

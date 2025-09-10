export const formatDate = (date: Date) => {
  return date.toISOString().split("T")[0];
};

/**
 * Sanitizes a string to be safe for use as a filename
 * Removes or replaces invalid characters for filenames
 */
export const sanitizeFilename = (filename: string): string => {
  // Replace invalid characters with underscores
  return filename.replace(/[<>:"/\\|?*]/g, "_").trim();
};

/**
 * Generates a PDF filename following the convention: projectname_workitemID_workItemName.pdf
 */
export const generatePdfFilename = (projectName: string, workItemId: number, workItemTitle: string): string => {
  const sanitizedProjectName = sanitizeFilename(projectName);
  const sanitizedTitle = sanitizeFilename(workItemTitle || "untitled");
  return `${sanitizedProjectName}_${workItemId}_${sanitizedTitle}.pdf`;
};

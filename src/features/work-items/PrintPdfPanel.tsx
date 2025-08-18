import React from "react";
import { jsPDF } from "jspdf";
import * as SDK from "azure-devops-extension-sdk";
import { IWorkItemFormService, WorkItemTrackingServiceIds } from "azure-devops-extension-api/WorkItemTracking";

export const PrintPdfPanel: React.FC = () => {

  const handlePrint = async () => {
    await SDK.init();

    // Get Work Item Form Service
    const workItemFormService = await SDK.getService<IWorkItemFormService>(WorkItemTrackingServiceIds.WorkItemFormService);

    // Get Work Item ID
    const workItemId = await workItemFormService.getId();

    // Get Work Item Fields
    const fields = await workItemFormService.getFieldValues(["System.Title", "System.State", "System.Description", "System.AssignedTo", "System.CreatedBy", "System.CreatedDate"]);

    // Generate PDF
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text(`Work Item #${workItemId}`, 10, 10);
    doc.setFontSize(12);
    let y = 20;
    doc.text(`Title: ${fields["System.Title"] || ""}`, 10, y); y += 8;
    doc.text(`State: ${fields["System.State"] || ""}`, 10, y); y += 8;
    doc.text(`Assigned To: ${fields["System.AssignedTo"] || ""}`, 10, y); y += 8;
    doc.text(`Created By: ${fields["System.CreatedBy"] || ""}`, 10, y); y += 8;
    doc.text(`Created Date: ${fields["System.CreatedDate"] || ""}`, 10, y); y += 8;
doc.text(`Description: ${typeof fields["System.Description"] === "string" ? fields["System.Description"].replace(/<[^>]+>/g, '') : ""}`, 10, y);
y += 8;

    doc.save(`WorkItem_${workItemId}.pdf`);
  };

  return (
    <div style={{ padding: "10px" }}>
      <button
        onClick={handlePrint}
        style={{
          backgroundColor: "#0078d4",
          color: "#fff",
          padding: "8px 16px",
          border: "none",
          borderRadius: "4px",
          cursor: "pointer"
        }}
      >
        Print PDF
      </button>
    </div>
  );
};

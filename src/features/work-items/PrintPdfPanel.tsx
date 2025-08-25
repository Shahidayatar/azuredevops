import React from "react";
import { jsPDF } from "jspdf";
import { getWorkItemFields, getCurrentWorkItemId } from "../../common/api";

export const PrintPdfPanel: React.FC = () => {
  const handlePrint = async () => {
    // Get Work Item data using common APIs
    const workItemId = await getCurrentWorkItemId();
    const fields = await getWorkItemFields([
      "System.Title",
      "System.State",
      "System.Description",
      "System.AssignedTo",
      "System.CreatedBy",
      "System.CreatedDate"
    ]);

    // Generate PDF (with HTML description)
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
    doc.text(`Description:`, 10, y); y += 8;

    const tempDiv = document.createElement("div");
    tempDiv.innerHTML = fields["System.Description"] || "";
    await doc.html(tempDiv, {
      x: 10,
      y: y,
      width: 180,
      windowWidth: 800
    });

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

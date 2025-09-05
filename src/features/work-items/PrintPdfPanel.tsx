import React from "react";
import { jsPDF } from "jspdf";
import * as SDK from "azure-devops-extension-sdk";
import { getWorkItemFields, getCurrentWorkItemId } from "../../common/api";

export const PrintPdfPanel: React.FC = () => {
const handlePrint = async () => {
  const workItemId = await getCurrentWorkItemId();
  const fields = await getWorkItemFields([
    "System.Title",
    "System.State",
    "System.Description"
  ]);

  const doc = new jsPDF();
  doc.setFontSize(16);
  doc.text(`Work Item #${workItemId}`, 10, 10);

  let y = 20;
  doc.setFontSize(12);
  doc.text(`Title: ${fields["System.Title"] || ""}`, 10, y); y += 8;
  doc.text(`State: ${fields["System.State"] || ""}`, 10, y); y += 8;
  doc.text(`Description:`, 10, y); y += 8;

  const tempDiv = document.createElement("div");
  tempDiv.innerHTML = fields["System.Description"] || "";

  const imgTags = Array.from(tempDiv.querySelectorAll("img"));

  for (const img of imgTags) {
    try {
      const token = await SDK.getAccessToken();
      const response = await fetch(img.src, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const blob = await response.blob();
      const reader = new FileReader();

      await new Promise<void>((resolve) => {
        reader.onloadend = () => {
          const base64 = reader.result as string;
          // Render image directly into PDF
          doc.addImage(base64, "PNG", 10, y, 100, 80);
          y += 90; // move cursor down for next content
          resolve();
        };
        reader.readAsDataURL(blob);
      });
    } catch (e) {
      console.error("Failed to fetch image:", img.src, e);
    }
  }

  // Render remaining description text without images
  tempDiv.querySelectorAll("img").forEach((el) => el.remove());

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

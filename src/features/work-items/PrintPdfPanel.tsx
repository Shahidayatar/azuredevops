import React from "react";

export const PrintPdfPanel: React.FC = () => {
  return (
    <div style={{ padding: "10px" }}>
      <button
        onClick={() => alert("Print PDF button clicked! (POC only with react. testing out our Azure Pipelines. see why not triggering)") }
        style={{
          backgroundColor: "#0078d4",
          color: "#fff",
          padding: "8px 16px",
          border: "none",
          borderRadius: "4px",
          cursor: "pointer",
        }}
      >
        Print PDF
      </button>
    </div>
  );
};

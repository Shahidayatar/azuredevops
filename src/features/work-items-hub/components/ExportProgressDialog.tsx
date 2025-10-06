import React from 'react';

interface ExportProgressDialogProps {
  onCancel: () => void;
}

export const ExportProgressDialog: React.FC<ExportProgressDialogProps> = ({ onCancel }) => {
  return (
    <div className="progress-overlay">
      <div className="progress-dialog">
        <h3>Exporting Work Items</h3>
        <div className="progress-content">
          <div className="progress-spinner">⏳</div>
          <p>Generating PDF files for selected work items...</p>
          <p className="progress-note">This may take a few moments depending on the number of items.</p>
        </div>
        <div className="progress-actions">
          <button onClick={onCancel} className="cancel-button">
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};
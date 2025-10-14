import React from 'react';
import { createRoot } from 'react-dom/client';
import * as AzureDevOpsSDK from "azure-devops-extension-sdk";
import { WorkItemsHub } from './WorkItemsHub';
import { TelemetryAPI, QuickTelemetry } from "../../telemetry";

// CSS styles for the hub
const styles = `
  /* Work Items Hub Styles */
  .work-items-hub {
    height: 100vh;
    display: flex;
    flex-direction: column;
    background: #f6f8fa;
  }

  /* Toolbar Styles */
  .work-items-toolbar {
    background: white;
    border-bottom: 1px solid #d0d7de;
    padding: 0;
  }

  .toolbar-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 12px 16px;
    gap: 16px;
  }

  .toolbar-filters {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 8px 16px;
    background: #f6f8fa;
    border-top: 1px solid #d0d7de;
  }

  .toolbar-left {
    display: flex;
    align-items: center;
    gap: 16px;
    flex: 1;
  }

  .toolbar-right {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .search-form {
    display: flex;
    gap: 4px;
  }

  .search-input {
    padding: 6px 12px;
    border: 1px solid #d0d7de;
    border-radius: 4px;
    font-size: 14px;
    min-width: 250px;
  }

  .search-button {
    padding: 6px 12px;
    background: #0969da;
    color: white;
    border: none;
    border-radius: 4px;
    cursor: pointer;
  }

  .search-button:hover:not(:disabled) {
    background: #0860ca;
  }

  .search-button:disabled {
    background: #8c959f;
    cursor: not-allowed;
  }

  .filter-info {
    color: #656d76;
    font-size: 14px;
  }

  .toolbar-button {
    padding: 6px 12px;
    background: #f6f8fa;
    border: 1px solid #d0d7de;
    border-radius: 4px;
    cursor: pointer;
    font-size: 14px;
    display: flex;
    align-items: center;
    gap: 4px;
    white-space: nowrap;
  }

  .toolbar-button:hover:not(:disabled) {
    background: #f3f4f6;
  }

  .toolbar-button:disabled {
    background: #f6f8fa;
    color: #8c959f;
    cursor: not-allowed;
  }

  .export-button {
    background: #0969da !important;
    color: white !important;
    border-color: #0969da;
  }

  .export-button:hover:not(:disabled) {
    background: #0860ca !important;
  }

  .export-all-button {
    background: #1f883d !important;
    color: white !important;
    border-color: #1f883d;
  }

  .export-all-button:hover:not(:disabled) {
    background: #1a7f37 !important;
  }

  /* Filter Styles */
  .filter-group {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .filter-group label {
    font-size: 14px;
    font-weight: 500;
    color: #24292f;
    white-space: nowrap;
  }

  .filter-select {
    padding: 4px 8px;
    border: 1px solid #d0d7de;
    border-radius: 4px;
    font-size: 14px;
    min-width: 120px;
    background: white;
  }

  .filter-select:focus {
    outline: 2px solid #0969da;
    border-color: #0969da;
  }

  .filter-select:disabled {
    background: #f6f8fa;
    color: #8c959f;
    cursor: not-allowed;
  }

  .clear-filters-button {
    padding: 4px 8px;
    background: #dc3545;
    color: white;
    border: none;
    border-radius: 4px;
    cursor: pointer;
    font-size: 12px;
    white-space: nowrap;
  }

  .clear-filters-button:hover:not(:disabled) {
    background: #c82333;
  }

  .clear-filters-button:disabled {
    background: #8c959f;
    cursor: not-allowed;
  }

  .filtered-indicator {
    color: #0969da;
    font-weight: 500;
  }

  /* Grid Styles */
  .work-items-grid {
    flex: 1;
    overflow: auto;
    background: white;
    margin: 16px;
    border: 1px solid #d0d7de;
    border-radius: 6px;
  }

  .grid-table {
    width: 100%;
    border-collapse: collapse;
  }

  .grid-table th,
  .grid-table td {
    text-align: left;
    padding: 8px 12px;
    border-bottom: 1px solid #d0d7de;
  }

  .grid-table th {
    background: #f6f8fa;
    font-weight: 600;
    position: sticky;
    top: 0;
    z-index: 1;
  }

  .grid-table tr:hover {
    background: #f6f8fa;
  }

  .grid-table tr.selected {
    background: #dbeafe;
  }

  .grid-table tr.selected:hover {
    background: #bfdbfe;
  }

  .select-column {
    width: 40px;
  }

  .id-column {
    width: 80px;
  }

  .type-column {
    width: 120px;
  }

  .title-column {
    width: auto;
    min-width: 200px;
  }

  .state-column {
    width: 100px;
  }

  .assigned-column {
    width: 150px;
  }

  .date-column {
    width: 120px;
  }

  .work-item-link {
    color: #0969da;
    text-decoration: none;
    font-weight: 500;
  }

  .work-item-link:hover {
    text-decoration: underline;
  }

  .work-item-type {
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: 14px;
  }

  .work-item-title-link {
    display: block;
    max-width: 300px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    color: #0969da;
    text-decoration: none;
    font-weight: 500;
  }

  .work-item-title-link:hover {
    text-decoration: underline;
  }

  .state-badge {
    padding: 2px 8px;
    border-radius: 12px;
    color: white;
    font-size: 12px;
    font-weight: 500;
  }

  /* Loading and Empty States */
  .grid-loading,
  .grid-empty {
    display: flex;
    justify-content: center;
    align-items: center;
    height: 300px;
    color: #656d76;
    font-size: 16px;
  }

  .empty-message h3 {
    margin: 0 0 8px 0;
    color: #24292f;
  }

  .empty-message p {
    margin: 0;
    color: #656d76;
  }

  /* Progress Dialog */
  .progress-overlay {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.5);
    display: flex;
    justify-content: center;
    align-items: center;
    z-index: 1000;
  }

  .progress-dialog {
    background: white;
    padding: 24px;
    border-radius: 8px;
    min-width: 300px;
    text-align: center;
  }

  .progress-dialog h3 {
    margin: 0 0 16px 0;
    color: #24292f;
  }

  .progress-content {
    margin: 16px 0;
  }

  .progress-spinner {
    font-size: 24px;
    margin-bottom: 12px;
  }

  .progress-note {
    font-size: 14px;
    color: #656d76;
  }

  .progress-actions {
    margin-top: 20px;
  }

  .cancel-button {
    padding: 8px 16px;
    background: #f6f8fa;
    border: 1px solid #d0d7de;
    border-radius: 4px;
    cursor: pointer;
  }

  .cancel-button:hover {
    background: #f3f4f6;
  }

  /* Error Styles */
  .error-container {
    padding: 24px;
    text-align: center;
  }

  .error-message {
    background: #fff2f2;
    border: 1px solid #fecaca;
    color: #dc2626;
    padding: 12px 16px;
    margin-bottom: 16px;
    border-radius: 6px;
  }

  .retry-button {
    padding: 8px 16px;
    background: #0969da;
    color: white;
    border: none;
    border-radius: 4px;
    cursor: pointer;
  }

  .retry-button:hover {
    background: #0860ca;
  }
`;

// Initialize the Azure DevOps SDK
AzureDevOpsSDK.init();

// Wait for SDK to be ready, then render the hub
AzureDevOpsSDK.ready().then(async () => {
  // Initialize telemetry system
  try {
    await TelemetryAPI.initialize();
    
    // Initialize enhanced telemetry session
    const { EnhancedTelemetry } = await import("../../telemetry");
    EnhancedTelemetry.initSession();
    EnhancedTelemetry.trackPageView('work-items-hub');
    
    QuickTelemetry.extensionLoaded();
    QuickTelemetry.hubAccessed();
  } catch (error) {
    console.warn("[PDF Extension] Hub telemetry initialization failed:", error);
  }

  // Add styles to the document
  const styleSheet = document.createElement('style');
  styleSheet.textContent = styles;
  document.head.appendChild(styleSheet);

  // Render the React app
  const appElement = document.getElementById('app');
  if (appElement) {
    const root = createRoot(appElement);
    root.render(<WorkItemsHub />);
  }

  AzureDevOpsSDK.notifyLoadSucceeded();
}).catch(error => {
  console.error('Failed to initialize work items hub:', error);
  
  // Track initialization error
  TelemetryAPI.trackError('initialization-error', error.message, {
    operationName: 'hub-init'
  });
  
  AzureDevOpsSDK.notifyLoadFailed(error);
});
/**
 * Application Insights Configuration
 * 
 * This file contains the configuration for Azure Application Insights telemetry.
 * Keep this separate from main application code for easy maintenance and security.
 */

// Import version from VSS extension manifest (bundled at build time)
import vssExtension from '../../../vss-extension.json';

/**
 * Application Insights Configuration
 * Uses the connection string provided for the ELCA project
 */
export const APP_INSIGHTS_CONFIG = {
  // Connection string from your Azure Application Insights resource
  connectionString: "InstrumentationKey=e1fb3636-e4c1-4d74-b1f1-434c108dcab3;IngestionEndpoint=https://westeurope-5.in.applicationinsights.azure.com/;LiveEndpoint=https://westeurope.livediagnostics.monitor.azure.com/;ApplicationId=d8632226-0881-4297-848b-d058932be49d",
  
  // Sampling configuration (100% for v1, can be reduced later if needed)
  samplingPercentage: 100,
  
  // Enable/disable features
  disableExceptionTracking: false, // Keep exception tracking enabled
  disableTelemetry: false, // Enable telemetry
  
  // Autocollection settings
  enableAutoRouteTracking: false, // We don't need route tracking in extension
  disableAjaxTracking: false, // Track AJAX calls to Azure DevOps APIs
  
  // Session and user tracking
  enableCookiesUsage: true,
  
  // Performance settings
  maxBatchSizeInBytes: 102400, // 100KB batches
  maxBatchInterval: 15000, // Send every 15 seconds
  
  // Extension info
  instrumentationKey: "e1fb3636-e4c1-4d74-b1f1-434c108dcab3"
} as const;

/**
 * Environment configuration
 * Determines if we're in development or production mode
 */
export const TELEMETRY_CONFIG = {
  // Enable/disable telemetry based on environment
  enabled: true, // Set to false to completely disable telemetry
  
  // Development mode settings
  isDevelopment: false, // Set to true during development to see console logs
  
  // Custom dimensions that will be added to all events
  customDimensions: {
    extensionVersion: vssExtension.version,
    extensionId: "elcaInformatik.print-pdf-button",
    publisher: "elcaInformatik"
  },
  
  // Event names for different telemetry events
  eventNames: {
    pdfGenerated: "PDF_Generated",
    pdfGenerationFailed: "PDF_Generation_Failed",
    templateSelected: "Template_Selected",
    customFieldsSelected: "Custom_Fields_Selected",
    extensionLoaded: "Extension_Loaded",
    userAction: "User_Action",
    performanceMetric: "Performance_Metric",
    error: "Extension_Error"
  }
} as const;

/**
 * Data retention and privacy settings
 */
export const PRIVACY_CONFIG = {
  // What user data we collect (for transparency)
  collectsPersonalData: false, // We don't collect PII
  collectsUsageData: true, // We collect usage patterns
  
  // Data anonymization
  anonymizeUserIds: true, // Hash user IDs before sending
  anonymizeProjectNames: true, // Hash project names before sending
  
  // What metrics we track
  trackedMetrics: [
    "pdf_generation_count",
    "template_usage",
    "custom_fields_usage",
    "work_item_types",
    "export_methods",
    "performance_timing",
    "error_rates"
  ]
} as const;
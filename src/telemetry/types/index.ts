/**
 * Telemetry Types and Interfaces
 * 
 * This file defines all the types and interfaces used for telemetry tracking.
 * Separating types helps maintain clean architecture and type safety.
 */

/**
 * PDF Generation Telemetry Data
 * Tracks information about each PDF generation event
 */
export interface PdfGenerationTelemetry {
  // Basic generation info
  templateType: 'Internal' | 'External' | 'Custom';
  workItemType: string; // Bug, Task, Feature, User Story, etc.
  workItemId: number;
  exportMethod: 'context-menu' | 'panel' | 'hub' | 'bulk-export';
  exportType: 'single' | 'with-children' | 'selected-items';
  
  // Content options
  includeComments: boolean;
  includeAttachments: boolean;
  includeLinks: boolean;
  
  // Custom fields (for Custom template)
  selectedCustomFields?: string[];
  customFieldCount?: number;
  
  // Performance metrics
  generationTimeMs: number;
  estimatedFileSizeKB?: number;
  
  // Context information
  projectName: string; // Will be hashed for privacy
  organizationName: string; // Will be hashed for privacy
  
  // Success/failure
  success: boolean;
  errorType?: string;
  errorMessage?: string;
}

/**
 * User Session Telemetry
 * Tracks user behavior and session information
 */
export interface UserSessionTelemetry {
  // User context (anonymized)
  userIdHash: string; // Hashed user ID for privacy
  organizationHash: string; // Hashed organization name
  
  // Session info
  sessionId: string;
  sessionStartTime: Date;
  
  // Browser/environment
  browserName?: string;
  browserVersion?: string;
  deviceType?: 'desktop' | 'mobile' | 'tablet';
  
  // Extension info
  extensionVersion: string;
  azureDevOpsVersion?: string;
}

/**
 * Feature Usage Telemetry
 * Tracks which features are being used
 */
export interface FeatureUsageTelemetry {
  featureName: string;
  featureAction: string;
  timestamp: Date;
  
  // Context
  workItemType?: string;
  templateType?: string;
  
  // Additional properties
  properties?: Record<string, string | number | boolean>;
}

/**
 * Performance Telemetry
 * Tracks performance metrics for the extension
 */
export interface PerformanceTelemetry {
  operationName: string;
  operationType: 'pdf-generation' | 'data-loading' | 'ui-interaction' | 'api-call';
  durationMs: number;
  
  // Success/failure
  success: boolean;
  errorType?: string;
  
  // Context
  itemCount?: number;
  dataSize?: number;
  
  // Additional metrics
  memoryUsageMB?: number;
  cpuUsage?: number;
}

/**
 * Error Telemetry
 * Tracks errors and exceptions in the extension
 */
export interface ErrorTelemetry {
  errorType: 'javascript-error' | 'api-error' | 'pdf-generation-error' | 'user-error';
  errorMessage: string;
  errorStack?: string;
  
  // Context where error occurred
  operationName?: string;
  workItemId?: number;
  templateType?: string;
  
  // Recovery info
  userRecovered?: boolean;
  recoveryAction?: string;
}

/**
 * Custom Dimensions
 * Standard properties added to all telemetry events
 */
export interface CustomDimensions {
  extensionVersion: string;
  extensionId: string;
  publisher: string;
  azureDevOpsArea: 'work-items' | 'boards' | 'backlog' | 'hub';
  userRole?: string; // If available from Azure DevOps context
}

/**
 * Telemetry Event Types
 * Union type of all possible telemetry events
 */
export type TelemetryEvent = {
  eventType: 'pdf-generated';
  data: PdfGenerationTelemetry;
} | {
  eventType: 'session-started';
  data: UserSessionTelemetry;
} | {
  eventType: 'feature-used';
  data: FeatureUsageTelemetry;
} | {
  eventType: 'performance-measured';
  data: PerformanceTelemetry;
} | {
  eventType: 'error-occurred';
  data: ErrorTelemetry;
};

/**
 * Telemetry Service Interface
 * Defines the contract for the telemetry service
 */
export interface ITelemetryService {
  // Initialization
  initialize(): Promise<void>;
  isInitialized(): boolean;
  
  // Event tracking
  trackPdfGeneration(data: PdfGenerationTelemetry): void;
  trackFeatureUsage(data: FeatureUsageTelemetry): void;
  trackPerformance(data: PerformanceTelemetry): void;
  trackError(data: ErrorTelemetry): void;
  
  // Custom events
  trackCustomEvent(eventName: string, properties?: Record<string, any>): void;
  
  // Session management
  startSession(sessionData: Partial<UserSessionTelemetry>): void;
  endSession(): void;
  
  // Batch operations
  flush(): Promise<void>;
  
  // Privacy controls
  setUserId(userId: string): void;
  clearUserId(): void;
  enableTelemetry(): void;
  disableTelemetry(): void;
}

/**
 * Configuration Options for Telemetry Service
 */
export interface TelemetryServiceOptions {
  enabled: boolean;
  isDevelopment: boolean;
  anonymizeData: boolean;
  batchSize: number;
  flushInterval: number;
  enableConsoleLogging: boolean;
}

/**
 * Telemetry Context
 * Contextual information available throughout the extension
 */
export interface TelemetryContext {
  // Azure DevOps context
  organizationName?: string;
  projectName?: string;
  currentUser?: {
    id: string;
    displayName: string;
    email?: string;
  };
  
  // Current work item context (if available)
  currentWorkItem?: {
    id: number;
    type: string;
    state: string;
  };
  
  // Extension context
  extensionVersion: string;
  extensionMode: 'panel' | 'context-menu' | 'hub';
}

/**
 * Privacy Settings
 * Controls what data is collected and how it's anonymized
 */
export interface PrivacySettings {
  collectUserInfo: boolean;
  collectProjectInfo: boolean;
  collectWorkItemDetails: boolean;
  hashSensitiveData: boolean;
  retentionDays: number;
}

/**
 * Event Names
 * Constants for telemetry event names to avoid typos
 */
export const TELEMETRY_EVENTS = {
  // PDF Generation Events
  PDF_GENERATED: 'PDF_Generated',
  PDF_GENERATION_STARTED: 'PDF_Generation_Started',
  PDF_GENERATION_FAILED: 'PDF_Generation_Failed',
  
  // Template Events
  TEMPLATE_SELECTED: 'Template_Selected',
  TEMPLATE_CUSTOMIZED: 'Template_Customized',
  CUSTOM_FIELDS_SELECTED: 'Custom_Fields_Selected',
  
  // User Interaction Events
  EXTENSION_LOADED: 'Extension_Loaded',
  PANEL_OPENED: 'Panel_Opened',
  MENU_ACTION_CLICKED: 'Menu_Action_Clicked',
  HUB_ACCESSED: 'Hub_Accessed',
  
  // Performance Events
  PERFORMANCE_MEASURED: 'Performance_Measured',
  LOADING_TIME_TRACKED: 'Loading_Time_Tracked',
  
  // Error Events
  ERROR_OCCURRED: 'Error_Occurred',
  API_ERROR: 'API_Error',
  USER_ERROR: 'User_Error',
  
  // Session Events
  SESSION_STARTED: 'Session_Started',
  SESSION_ENDED: 'Session_Ended'
} as const;

/**
 * Performance Metrics Names
 */
export const PERFORMANCE_METRICS = {
  PDF_GENERATION_TIME: 'pdf_generation_time',
  DATA_LOADING_TIME: 'data_loading_time',
  UI_RENDER_TIME: 'ui_render_time',
  API_RESPONSE_TIME: 'api_response_time',
  EXTENSION_STARTUP_TIME: 'extension_startup_time'
} as const;

/**
 * Error Categories
 */
export const ERROR_CATEGORIES = {
  JAVASCRIPT_ERROR: 'javascript_error',
  API_ERROR: 'api_error',
  PDF_GENERATION_ERROR: 'pdf_generation_error',
  USER_INPUT_ERROR: 'user_input_error',
  CONFIGURATION_ERROR: 'configuration_error',
  NETWORK_ERROR: 'network_error'
} as const;
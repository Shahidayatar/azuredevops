/**
 * Telemetry Integration Wrapper
 * 
 * This is the main entry point for telemetry in your application.
 * It provides a simple, clean interface that your existing code can use
 * without major modifications. The implementation can be swapped out easily.
 */

import { AppInsightsTelemetryService } from './services/AppInsightsTelemetryService';
import { 
  PdfGenerationTelemetry, 
  FeatureUsageTelemetry, 
  PerformanceTelemetry, 
  ErrorTelemetry,
  TELEMETRY_EVENTS,
  PERFORMANCE_METRICS,
  ERROR_CATEGORIES
} from './types';

/**
 * Global Telemetry Instance
 * Singleton instance that can be used throughout the application
 */
class TelemetryManager {
  private telemetryService: AppInsightsTelemetryService;
  private isEnabled: boolean = true;

  constructor() {
    this.telemetryService = new AppInsightsTelemetryService({
      enabled: true,
      isDevelopment: false, // Set to true during development
      anonymizeData: true,
      batchSize: 10,
      flushInterval: 30000, // 30 seconds
      enableConsoleLogging: false // Set to true for debugging
    });
  }

  /**
   * Initialize telemetry system
   * Call this once when your extension loads
   */
  async initialize(): Promise<void> {
    if (!this.isEnabled) return;
    
    try {
      await this.telemetryService.initialize();
      console.log('[ELCA PDF Extension] Telemetry initialized successfully');
    } catch (error) {
      console.error('[ELCA PDF Extension] Failed to initialize telemetry:', error);
    }
  }

  /**
   * Enable or disable telemetry
   */
  setEnabled(enabled: boolean): void {
    this.isEnabled = enabled;
    if (enabled) {
      this.telemetryService.enableTelemetry();
    } else {
      this.telemetryService.disableTelemetry();
    }
  }

  /**
   * Track PDF generation - call this from your PDF generation service
   */
  trackPdfGeneration(options: {
    templateType: 'Internal' | 'External' | 'Custom';
    workItemType: string;
    workItemId: number;
    exportMethod: 'context-menu' | 'panel' | 'hub' | 'bulk-export';
    exportType: 'single' | 'with-children' | 'selected-items';
    includeComments: boolean;
    includeAttachments: boolean;
    includeLinks: boolean;
    selectedCustomFields?: string[];
    generationTimeMs: number;
    estimatedFileSizeKB?: number;
    projectName: string;
    organizationName: string;
    success: boolean;
    errorType?: string;
    errorMessage?: string;
  }): void {
    if (!this.isEnabled || !this.telemetryService.isInitialized()) return;

    const telemetryData: PdfGenerationTelemetry = {
      templateType: options.templateType,
      workItemType: options.workItemType,
      workItemId: options.workItemId,
      exportMethod: options.exportMethod,
      exportType: options.exportType,
      includeComments: options.includeComments,
      includeAttachments: options.includeAttachments,
      includeLinks: options.includeLinks,
      selectedCustomFields: options.selectedCustomFields,
      customFieldCount: options.selectedCustomFields?.length || 0,
      generationTimeMs: options.generationTimeMs,
      estimatedFileSizeKB: options.estimatedFileSizeKB,
      projectName: options.projectName,
      organizationName: options.organizationName,
      success: options.success,
      errorType: options.errorType,
      errorMessage: options.errorMessage
    };

    this.telemetryService.trackPdfGeneration(telemetryData);
  }

  /**
   * Track feature usage - call this when users interact with features
   */
  trackFeatureUsage(featureName: string, action: string, properties?: Record<string, any>): void {
    if (!this.isEnabled || !this.telemetryService.isInitialized()) return;

    const telemetryData: FeatureUsageTelemetry = {
      featureName,
      featureAction: action,
      timestamp: new Date(),
      properties
    };

    this.telemetryService.trackFeatureUsage(telemetryData);
  }

  /**
   * Track performance metrics - call this to measure operation timing
   */
  trackPerformance(operationName: string, durationMs: number, success: boolean = true, additionalData?: {
    operationType?: 'pdf-generation' | 'data-loading' | 'ui-interaction' | 'api-call';
    itemCount?: number;
    dataSize?: number;
    errorType?: string;
  }): void {
    if (!this.isEnabled || !this.telemetryService.isInitialized()) return;

    const telemetryData: PerformanceTelemetry = {
      operationName,
      operationType: additionalData?.operationType || 'pdf-generation',
      durationMs,
      success,
      errorType: additionalData?.errorType,
      itemCount: additionalData?.itemCount,
      dataSize: additionalData?.dataSize
    };

    this.telemetryService.trackPerformance(telemetryData);
  }

  /**
   * Track errors - call this when errors occur
   */
  trackError(errorType: string, errorMessage: string, additionalInfo?: {
    operationName?: string;
    workItemId?: number;
    templateType?: string;
    errorStack?: string;
  }): void {
    if (!this.isEnabled || !this.telemetryService.isInitialized()) return;

    const telemetryData: ErrorTelemetry = {
      errorType: errorType as any,
      errorMessage,
      errorStack: additionalInfo?.errorStack,
      operationName: additionalInfo?.operationName,
      workItemId: additionalInfo?.workItemId,
      templateType: additionalInfo?.templateType
    };

    this.telemetryService.trackError(telemetryData);
  }

  /**
   * Track custom events - for any other events you want to track
   */
  trackCustomEvent(eventName: string, properties?: Record<string, any>): void {
    if (!this.isEnabled || !this.telemetryService.isInitialized()) return;
    
    this.telemetryService.trackCustomEvent(eventName, properties);
  }

  /**
   * Set user context - call this when you have user information
   */
  setUserContext(userId: string, organizationName?: string, projectName?: string): void {
    if (!this.isEnabled || !this.telemetryService.isInitialized()) return;

    this.telemetryService.setUserId(userId);
    
    // Start session with context
    this.telemetryService.startSession({
      userIdHash: userId,
      organizationHash: organizationName,
      sessionStartTime: new Date(),
      extensionVersion: '4.0.8',
      deviceType: 'desktop'
    });
  }

  /**
   * Flush all pending telemetry - call this when extension is closing
   */
  async flush(): Promise<void> {
    if (!this.isEnabled || !this.telemetryService.isInitialized()) return;
    
    try {
      await this.telemetryService.flush();
    } catch (error) {
      console.error('[ELCA PDF Extension] Failed to flush telemetry:', error);
    }
  }
}

// Create singleton instance
const telemetryManager = new TelemetryManager();

// Export the singleton instance
export { telemetryManager as Telemetry };

// Export types for use in other files
export {
  TELEMETRY_EVENTS,
  PERFORMANCE_METRICS,
  ERROR_CATEGORIES
} from './types';

// Export individual functions for easier integration (these all use the singleton instance)
export const TelemetryAPI = {
  /**
   * Initialize the telemetry system - call once during extension startup
   */
  initialize: () => telemetryManager.initialize(),

  /**
   * Enable/disable telemetry
   */
  setEnabled: (enabled: boolean) => telemetryManager.setEnabled(enabled),

  /**
   * Track PDF generation events
   */
  trackPdfGeneration: (options: Parameters<typeof telemetryManager.trackPdfGeneration>[0]) => 
    telemetryManager.trackPdfGeneration(options),

  /**
   * Track feature usage
   */
  trackFeatureUsage: (featureName: string, action: string, properties?: Record<string, any>) => 
    telemetryManager.trackFeatureUsage(featureName, action, properties),

  /**
   * Track performance metrics
   */
  trackPerformance: (operationName: string, durationMs: number, success?: boolean, additionalData?: any) => 
    telemetryManager.trackPerformance(operationName, durationMs, success, additionalData),

  /**
   * Track errors
   */
  trackError: (errorType: string, errorMessage: string, additionalInfo?: any) => 
    telemetryManager.trackError(errorType, errorMessage, additionalInfo),

  /**
   * Track custom events
   */
  trackCustomEvent: (eventName: string, properties?: Record<string, any>) => 
    telemetryManager.trackCustomEvent(eventName, properties),

  /**
   * Set user context
   */
  setUserContext: (userId: string, organizationName?: string, projectName?: string) => 
    telemetryManager.setUserContext(userId, organizationName, projectName),

  /**
   * Flush pending telemetry
   */
  flush: () => telemetryManager.flush()
} as const;

/**
 * Convenience functions for common telemetry scenarios
 */
export const QuickTelemetry = {
  /**
   * Track when extension loads
   */
  extensionLoaded: () => {
    telemetryManager.trackCustomEvent(TELEMETRY_EVENTS.EXTENSION_LOADED, {
      timestamp: new Date().toISOString()
    });
  },

  /**
   * Track when user opens the PDF panel
   */
  panelOpened: (workItemType?: string) => {
    telemetryManager.trackFeatureUsage('PDF Panel', 'opened', { workItemType });
  },

  /**
   * Track when user clicks context menu action
   */
  contextMenuUsed: (actionType: string, workItemType?: string) => {
    telemetryManager.trackFeatureUsage('Context Menu', actionType, { workItemType });
  },

  /**
   * Track when user accesses the hub
   */
  hubAccessed: () => {
    telemetryManager.trackFeatureUsage('Work Items Hub', 'accessed');
  },

  /**
   * Track template selection
   */
  templateSelected: (templateType: string, workItemType?: string) => {
    telemetryManager.trackCustomEvent(TELEMETRY_EVENTS.TEMPLATE_SELECTED, {
      templateType,
      workItemType
    });
  },

  /**
   * Track API errors
   */
  apiError: (operation: string, errorMessage: string) => {
    telemetryManager.trackError(ERROR_CATEGORIES.API_ERROR, errorMessage, {
      operationName: operation
    });
  },

  /**
   * Track JavaScript errors
   */
  jsError: (error: Error, context?: string) => {
    telemetryManager.trackError(ERROR_CATEGORIES.JAVASCRIPT_ERROR, error.message, {
      operationName: context,
      errorStack: error.stack
    });
  }
} as const;
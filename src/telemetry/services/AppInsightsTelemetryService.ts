/**
 * Application Insights Telemetry Service
 * 
 * This service handles all telemetry tracking using Azure Application Insights.
 * It provides a clean interface for tracking various events while keeping
 * the implementation separate from the main application code.
 */

import { ApplicationInsights } from '@microsoft/applicationinsights-web';
import { APP_INSIGHTS_CONFIG, TELEMETRY_CONFIG, PRIVACY_CONFIG } from '../config';
import { 
  ITelemetryService, 
  PdfGenerationTelemetry, 
  FeatureUsageTelemetry, 
  PerformanceTelemetry, 
  ErrorTelemetry, 
  UserSessionTelemetry,
  TelemetryContext,
  TelemetryServiceOptions,
  TELEMETRY_EVENTS,
  PERFORMANCE_METRICS,
  ERROR_CATEGORIES
} from '../types';

/**
 * Application Insights Telemetry Service Implementation
 */
export class AppInsightsTelemetryService implements ITelemetryService {
  private appInsights: ApplicationInsights;
  private isReady: boolean = false;
  private telemetryContext: TelemetryContext = {
    extensionVersion: TELEMETRY_CONFIG.customDimensions.extensionVersion,
    extensionMode: 'panel'
  };
  private options: TelemetryServiceOptions;
  private sessionId: string;

  constructor(options?: Partial<TelemetryServiceOptions>) {
    this.options = {
      enabled: TELEMETRY_CONFIG.enabled,
      isDevelopment: TELEMETRY_CONFIG.isDevelopment,
      anonymizeData: PRIVACY_CONFIG.anonymizeUserIds,
      batchSize: 10,
      flushInterval: 30000, // 30 seconds
      enableConsoleLogging: TELEMETRY_CONFIG.isDevelopment,
      ...options
    };

    this.sessionId = this.generateSessionId();
    this.appInsights = new ApplicationInsights({
      config: APP_INSIGHTS_CONFIG
    });
  }

  /**
   * Initialize the telemetry service
   */
  async initialize(): Promise<void> {
    try {
      if (!this.options.enabled) {
        this.log('Telemetry is disabled');
        return;
      }

      // Load and initialize Application Insights
      this.appInsights.loadAppInsights();
      
      // Set up global properties
      this.setupGlobalProperties();
      
      // Set up telemetry initializers
      this.setupTelemetryInitializers();
      
      this.isReady = true;
      this.log('Telemetry service initialized successfully');
      
      // Track extension initialization
      this.trackCustomEvent(TELEMETRY_EVENTS.EXTENSION_LOADED, {
        extensionVersion: this.telemetryContext.extensionVersion,
        sessionId: this.sessionId,
        timestamp: new Date().toISOString()
      });

    } catch (error) {
      this.logError('Failed to initialize telemetry service', error);
      this.isReady = false;
    }
  }

  /**
   * Check if the service is initialized
   */
  isInitialized(): boolean {
    return this.isReady && this.options.enabled;
  }

  /**
   * Track PDF generation event
   */
  trackPdfGeneration(data: PdfGenerationTelemetry): void {
    if (!this.isInitialized()) return;

    try {
      const eventData = {
        ...data,
        sessionId: this.sessionId,
        timestamp: new Date().toISOString(),
        // Anonymize sensitive data if privacy settings require it
        projectName: this.options.anonymizeData ? this.hashString(data.projectName) : data.projectName,
        organizationName: this.options.anonymizeData ? this.hashString(data.organizationName) : data.organizationName
      };

      // Track the main event
      this.appInsights.trackEvent({
        name: TELEMETRY_EVENTS.PDF_GENERATED,
        properties: {
          templateType: eventData.templateType,
          workItemType: eventData.workItemType,
          exportMethod: eventData.exportMethod,
          exportType: eventData.exportType,
          includeComments: eventData.includeComments.toString(),
          includeAttachments: eventData.includeAttachments.toString(),
          includeLinks: eventData.includeLinks.toString(),
          customFieldCount: eventData.customFieldCount?.toString() || '0',
          projectName: eventData.projectName,
          organizationName: eventData.organizationName,
          success: eventData.success.toString(),
          errorType: eventData.errorType || '',
          sessionId: eventData.sessionId
        },
        measurements: {
          generationTimeMs: eventData.generationTimeMs,
          estimatedFileSizeKB: eventData.estimatedFileSizeKB || 0,
          workItemId: eventData.workItemId
        }
      });

      // Track performance metric separately
      this.appInsights.trackMetric({
        name: PERFORMANCE_METRICS.PDF_GENERATION_TIME,
        average: eventData.generationTimeMs,
        properties: {
          templateType: eventData.templateType,
          workItemType: eventData.workItemType,
          success: eventData.success.toString()
        }
      });

      // Track custom fields usage if applicable
      if (eventData.selectedCustomFields && eventData.selectedCustomFields.length > 0) {
        this.appInsights.trackEvent({
          name: TELEMETRY_EVENTS.CUSTOM_FIELDS_SELECTED,
          properties: {
            fieldCount: eventData.selectedCustomFields.length.toString(),
            fields: eventData.selectedCustomFields.join(','),
            workItemType: eventData.workItemType,
            sessionId: eventData.sessionId
          }
        });
      }

      this.log('PDF generation event tracked', eventData);

    } catch (error) {
      this.logError('Failed to track PDF generation event', error);
    }
  }

  /**
   * Track feature usage
   */
  trackFeatureUsage(data: FeatureUsageTelemetry): void {
    if (!this.isInitialized()) return;

    try {
      this.appInsights.trackEvent({
        name: 'Feature_Used',
        properties: {
          featureName: data.featureName,
          featureAction: data.featureAction,
          workItemType: data.workItemType || '',
          templateType: data.templateType || '',
          sessionId: this.sessionId,
          timestamp: data.timestamp.toISOString(),
          ...(data.properties || {})
        }
      });

      this.log('Feature usage event tracked', data);

    } catch (error) {
      this.logError('Failed to track feature usage event', error);
    }
  }

  /**
   * Track performance metrics
   */
  trackPerformance(data: PerformanceTelemetry): void {
    if (!this.isInitialized()) return;

    try {
      // Track as both event and metric
      this.appInsights.trackEvent({
        name: TELEMETRY_EVENTS.PERFORMANCE_MEASURED,
        properties: {
          operationName: data.operationName,
          operationType: data.operationType,
          success: data.success.toString(),
          errorType: data.errorType || '',
          sessionId: this.sessionId
        },
        measurements: {
          durationMs: data.durationMs,
          itemCount: data.itemCount || 0,
          dataSize: data.dataSize || 0,
          memoryUsageMB: data.memoryUsageMB || 0
        }
      });

      // Track performance metric
      this.appInsights.trackMetric({
        name: data.operationName,
        average: data.durationMs,
        properties: {
          operationType: data.operationType,
          success: data.success.toString()
        }
      });

      this.log('Performance event tracked', data);

    } catch (error) {
      this.logError('Failed to track performance event', error);
    }
  }

  /**
   * Track errors and exceptions
   */
  trackError(data: ErrorTelemetry): void {
    if (!this.isInitialized()) return;

    try {
      // Create error object
      const error = new Error(data.errorMessage);
      if (data.errorStack) {
        error.stack = data.errorStack;
      }

      // Track exception
      this.appInsights.trackException({
        exception: error,
        properties: {
          errorType: data.errorType,
          operationName: data.operationName || '',
          workItemId: data.workItemId?.toString() || '',
          templateType: data.templateType || '',
          userRecovered: data.userRecovered?.toString() || 'false',
          recoveryAction: data.recoveryAction || '',
          sessionId: this.sessionId
        }
      });

      // Also track as custom event for easier querying
      this.appInsights.trackEvent({
        name: TELEMETRY_EVENTS.ERROR_OCCURRED,
        properties: {
          errorType: data.errorType,
          errorMessage: data.errorMessage,
          operationName: data.operationName || '',
          sessionId: this.sessionId
        }
      });

      this.log('Error event tracked', data);

    } catch (error) {
      this.logError('Failed to track error event', error);
    }
  }

  /**
   * Track custom events
   */
  trackCustomEvent(eventName: string, properties?: Record<string, any>): void {
    if (!this.isInitialized()) return;

    try {
      this.appInsights.trackEvent({
        name: eventName,
        properties: {
          sessionId: this.sessionId,
          timestamp: new Date().toISOString(),
          ...properties
        }
      });

      this.log('Custom event tracked', { eventName, properties });

    } catch (error) {
      this.logError('Failed to track custom event', error);
    }
  }

  /**
   * Start user session tracking
   */
  startSession(sessionData: Partial<UserSessionTelemetry>): void {
    if (!this.isInitialized()) return;

    try {
      // Update telemetry context
      if (sessionData.userIdHash) {
        this.appInsights.setAuthenticatedUserContext(
          this.options.anonymizeData ? this.hashString(sessionData.userIdHash) : sessionData.userIdHash
        );
      }

      // Track session start
      this.trackCustomEvent(TELEMETRY_EVENTS.SESSION_STARTED, {
        sessionId: this.sessionId,
        userIdHash: sessionData.userIdHash ? 
          (this.options.anonymizeData ? this.hashString(sessionData.userIdHash) : sessionData.userIdHash) : '',
        organizationHash: sessionData.organizationHash ?
          (this.options.anonymizeData ? this.hashString(sessionData.organizationHash) : sessionData.organizationHash) : '',
        extensionVersion: sessionData.extensionVersion || this.telemetryContext.extensionVersion,
        browserName: sessionData.browserName || '',
        deviceType: sessionData.deviceType || 'desktop'
      });

      this.log('Session started', sessionData);

    } catch (error) {
      this.logError('Failed to start session tracking', error);
    }
  }

  /**
   * End user session
   */
  endSession(): void {
    if (!this.isInitialized()) return;

    try {
      this.trackCustomEvent(TELEMETRY_EVENTS.SESSION_ENDED, {
        sessionId: this.sessionId,
        sessionDuration: Date.now() - parseInt(this.sessionId) // Rough duration calculation
      });

      this.log('Session ended');

    } catch (error) {
      this.logError('Failed to end session tracking', error);
    }
  }

  /**
   * Force flush all pending telemetry
   */
  async flush(): Promise<void> {
    if (!this.isInitialized()) return;

    try {
      this.appInsights.flush();
      this.log('Telemetry flushed');
    } catch (error) {
      this.logError('Failed to flush telemetry', error);
    }
  }

  /**
   * Set user ID for tracking
   */
  setUserId(userId: string): void {
    if (!this.isInitialized()) return;

    try {
      const hashedUserId = this.options.anonymizeData ? this.hashString(userId) : userId;
      this.appInsights.setAuthenticatedUserContext(hashedUserId);
      this.log('User ID set', { hashedUserId });
    } catch (error) {
      this.logError('Failed to set user ID', error);
    }
  }

  /**
   * Clear user ID
   */
  clearUserId(): void {
    if (!this.isInitialized()) return;

    try {
      this.appInsights.clearAuthenticatedUserContext();
      this.log('User ID cleared');
    } catch (error) {
      this.logError('Failed to clear user ID', error);
    }
  }

  /**
   * Enable telemetry
   */
  enableTelemetry(): void {
    this.options.enabled = true;
    this.log('Telemetry enabled');
  }

  /**
   * Disable telemetry
   */
  disableTelemetry(): void {
    this.options.enabled = false;
    this.log('Telemetry disabled');
  }

  /**
   * Update telemetry context
   */
  updateContext(context: Partial<TelemetryContext>): void {
    this.telemetryContext = { ...this.telemetryContext, ...context };
    this.log('Telemetry context updated', this.telemetryContext);
  }

  // Private helper methods

  private setupGlobalProperties(): void {
    // Add global custom dimensions to all telemetry
    this.appInsights.addTelemetryInitializer((envelope) => {
      envelope.tags = envelope.tags || {};
      envelope.tags["ai.cloud.role"] = "Azure DevOps Extension";
      envelope.tags["ai.application.ver"] = this.telemetryContext.extensionVersion;
      
      // Add custom dimensions
      envelope.data = envelope.data || {};
      envelope.data.properties = envelope.data.properties || {};
      Object.assign(envelope.data.properties, TELEMETRY_CONFIG.customDimensions);
      
      return true;
    });
  }

  private setupTelemetryInitializers(): void {
    // Add privacy controls
    this.appInsights.addTelemetryInitializer((envelope) => {
      if (!PRIVACY_CONFIG.collectsUsageData) {
        return false; // Don't send telemetry
      }
      
      // Remove PII if configured
      if (PRIVACY_CONFIG.anonymizeUserIds && envelope.data?.properties) {
        const props = envelope.data.properties;
        if (props.userId) {
          props.userId = this.hashString(props.userId);
        }
        if (props.projectName) {
          props.projectName = this.hashString(props.projectName);
        }
      }
      
      return true;
    });
  }

  private generateSessionId(): string {
    return Date.now().toString() + '-' + Math.random().toString(36).substr(2, 9);
  }

  private hashString(input: string): string {
    // Simple hash function for anonymization
    let hash = 0;
    if (input.length === 0) return hash.toString();
    
    for (let i = 0; i < input.length; i++) {
      const char = input.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    
    return Math.abs(hash).toString(36);
  }

  private log(message: string, data?: any): void {
    if (this.options.enableConsoleLogging) {
      console.log(`[Telemetry] ${message}`, data || '');
    }
  }

  private logError(message: string, error: any): void {
    if (this.options.enableConsoleLogging) {
      console.error(`[Telemetry Error] ${message}`, error);
    }
  }
}
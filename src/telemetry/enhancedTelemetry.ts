/**
 * Enhanced Telemetry Collection
 * Additional data points and metrics for comprehensive analytics
 */

import { TelemetryAPI } from './index';

export interface BrowserInfo {
  userAgent: string;
  language: string;
  platform: string;
  cookieEnabled: boolean;
  onLine: boolean;
  screenResolution: string;
  colorDepth: number;
  timezone: string;
}

export interface ExtensionUsageMetrics {
  sessionDurationMs: number;
  pageViewCount: number;
  featureInteractionCount: number;
  errorCount: number;
  lastActiveTime: Date;
}

export interface WorkItemAnalytics {
  workItemTypeDistribution: { [type: string]: number };
  stateDistribution: { [state: string]: number };
  priorityDistribution: { [priority: string]: number };
  assigneeDistribution: { [assignee: string]: number };
  customFieldsUsageCount: number;
  averageDescriptionLength: number;
  hasAttachments: boolean;
  hasComments: boolean;
  hasLinks: boolean;
}

export interface PerformanceMetrics {
  // Page load and rendering metrics
  pageLoadTimeMs: number;
  domContentLoadedMs: number;
  firstContentfulPaintMs?: number;
  largestContentfulPaintMs?: number;
  
  // Extension specific metrics
  extensionInitTimeMs: number;
  templateRenderTimeMs: number;
  apiCallLatency: { [endpoint: string]: number };
  
  // PDF generation metrics
  pdfGenerationSteps: {
    dataFetchMs: number;
    templateProcessingMs: number;
    renderingMs: number;
    downloadMs: number;
  };
}

export interface UserBehaviorMetrics {
  mostUsedTemplate: string;
  averageExportSize: number;
  preferredExportMethod: string;
  customFieldSelectionPatterns: string[];
  timeOfDayUsage: number; // Hour of day (0-23)
  dayOfWeekUsage: number; // Day of week (0-6)
  sessionActions: string[];
}

/**
 * Enhanced Telemetry Service
 * Provides additional telemetry collection methods beyond basic PDF generation tracking
 */
export class EnhancedTelemetryService {
  private static sessionStartTime = Date.now();
  private static pageViews = 0;
  private static featureInteractions = 0;
  private static errorCount = 0;
  private static lastActiveTime = new Date();
  private static sessionActions: string[] = [];

  /**
   * Collect comprehensive browser and system information
   */
  static getBrowserInfo(): BrowserInfo {
    const nav = navigator as any;
    
    return {
      userAgent: nav.userAgent || 'Unknown',
      language: nav.language || nav.userLanguage || 'Unknown',
      platform: nav.platform || 'Unknown',
      cookieEnabled: nav.cookieEnabled || false,
      onLine: nav.onLine || false,
      screenResolution: `${screen.width}x${screen.height}`,
      colorDepth: screen.colorDepth || 0,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Unknown'
    };
  }

  /**
   * Collect performance metrics including Web Vitals
   */
  static async getPerformanceMetrics(): Promise<Partial<PerformanceMetrics>> {
    const metrics: Partial<PerformanceMetrics> = {};
    
    // Basic navigation timing
    if (window.performance && window.performance.timing) {
      const timing = window.performance.timing;
      metrics.pageLoadTimeMs = timing.loadEventEnd - timing.navigationStart;
      metrics.domContentLoadedMs = timing.domContentLoadedEventEnd - timing.navigationStart;
    }
    
    // Web Vitals (if available)
    try {
      if ('web-vitals' in window) {
        // If web-vitals library is available, collect FCP and LCP
        const webVitals = (window as any)['web-vitals'];
        
        webVitals.getFCP((entry: any) => {
          metrics.firstContentfulPaintMs = entry.value;
        });
        
        webVitals.getLCP((entry: any) => {
          metrics.largestContentfulPaintMs = entry.value;
        });
      }
    } catch (error) {
      console.warn('Web Vitals not available:', error);
    }
    
    return metrics;
  }

  /**
   * Track user behavior patterns
   */
  static trackUserBehavior(action: string, context?: any): void {
    this.sessionActions.push(`${Date.now()}: ${action}`);
    this.featureInteractions++;
    this.lastActiveTime = new Date();
    
    // Track specific user behavior
    TelemetryAPI.trackCustomEvent('user-behavior', {
      action,
      context,
      sessionDurationMs: Date.now() - this.sessionStartTime,
      totalInteractions: this.featureInteractions,
      timeOfDay: new Date().getHours(),
      dayOfWeek: new Date().getDay()
    });
  }

  /**
   * Analyze work item data and extract insights
   */
  static analyzeWorkItemData(workItemsData: any[]): WorkItemAnalytics {
    const analytics: WorkItemAnalytics = {
      workItemTypeDistribution: {},
      stateDistribution: {},
      priorityDistribution: {},
      assigneeDistribution: {},
      customFieldsUsageCount: 0,
      averageDescriptionLength: 0,
      hasAttachments: false,
      hasComments: false,
      hasLinks: false
    };

    let totalDescriptionLength = 0;
    let itemsWithDescription = 0;

    workItemsData.forEach(item => {
      // Work item type distribution
      const type = item.workItemType || 'Unknown';
      analytics.workItemTypeDistribution[type] = (analytics.workItemTypeDistribution[type] || 0) + 1;

      // State distribution
      const state = item.state || 'Unknown';
      analytics.stateDistribution[state] = (analytics.stateDistribution[state] || 0) + 1;

      // Priority distribution
      const priority = item.priority?.toString() || 'Unknown';
      analytics.priorityDistribution[priority] = (analytics.priorityDistribution[priority] || 0) + 1;

      // Assignee distribution
      const assignee = item.assignedTo || 'Unassigned';
      analytics.assigneeDistribution[assignee] = (analytics.assigneeDistribution[assignee] || 0) + 1;

      // Custom fields usage
      if (item.customFields && Object.keys(item.customFields).length > 0) {
        analytics.customFieldsUsageCount += Object.keys(item.customFields).length;
      }

      // Description length
      if (item.description) {
        totalDescriptionLength += item.description.length;
        itemsWithDescription++;
      }

      // Check for attachments, comments, links
      if (item.attachments && item.attachments.length > 0) {
        analytics.hasAttachments = true;
      }
      if (item.comments && item.comments.length > 0) {
        analytics.hasComments = true;
      }
      if (item.links && Object.keys(item.links).length > 0) {
        analytics.hasLinks = true;
      }
    });

    analytics.averageDescriptionLength = itemsWithDescription > 0 
      ? Math.round(totalDescriptionLength / itemsWithDescription) 
      : 0;

    return analytics;
  }

  /**
   * Track detailed PDF generation performance
   */
  static trackPdfGenerationPerformance(
    steps: PerformanceMetrics['pdfGenerationSteps'],
    workItemCount: number,
    templateType: string,
    finalFileSizeKB: number
  ): void {
    const totalTime = steps.dataFetchMs + steps.templateProcessingMs + steps.renderingMs + steps.downloadMs;
    
    TelemetryAPI.trackPerformance('pdf-generation-detailed', totalTime, true, {
      operationType: 'pdf-generation',
      itemCount: workItemCount,
      dataSize: finalFileSizeKB
    });

    // Track individual steps
    TelemetryAPI.trackCustomEvent('pdf-generation-steps', {
      templateType,
      workItemCount,
      finalFileSizeKB,
      steps,
      totalTimeMs: totalTime,
      avgTimePerItem: Math.round(totalTime / workItemCount)
    });
  }

  /**
   * Track API call performance
   */
  static trackApiPerformance(endpoint: string, durationMs: number, success: boolean, errorType?: string): void {
    TelemetryAPI.trackPerformance(`api-${endpoint}`, durationMs, success, {
      operationType: 'api-call',
      errorType
    });
  }

  /**
   * Generate and send session summary
   */
  static async sendSessionSummary(): Promise<void> {
    const sessionDuration = Date.now() - this.sessionStartTime;
    const browserInfo = this.getBrowserInfo();
    const performanceMetrics = await this.getPerformanceMetrics();

    const sessionSummary = {
      sessionDurationMs: sessionDuration,
      pageViewCount: this.pageViews,
      featureInteractionCount: this.featureInteractions,
      errorCount: this.errorCount,
      browserInfo,
      performanceMetrics,
      sessionActions: this.sessionActions.slice(-50), // Last 50 actions
      timestamp: new Date().toISOString()
    };

    TelemetryAPI.trackCustomEvent('session-summary', sessionSummary);
  }

  /**
   * Track feature adoption and usage patterns
   */
  static trackFeatureAdoption(featureName: string, isFirstTime: boolean, userProfile?: any): void {
    TelemetryAPI.trackCustomEvent('feature-adoption', {
      featureName,
      isFirstTime,
      userProfile,
      sessionAge: Date.now() - this.sessionStartTime,
      totalInteractions: this.featureInteractions
    });
  }

  /**
   * Track errors with enhanced context
   */
  static trackEnhancedError(error: Error, context: any): void {
    this.errorCount++;
    
    const errorContext = {
      ...context,
      browserInfo: this.getBrowserInfo(),
      sessionDurationMs: Date.now() - this.sessionStartTime,
      recentActions: this.sessionActions.slice(-10), // Last 10 actions
      errorStack: error.stack,
      timestamp: new Date().toISOString()
    };

    TelemetryAPI.trackError('enhanced-error', error.message, errorContext);
  }

  /**
   * Track user satisfaction indicators
   */
  static trackUserSatisfaction(event: 'export-success' | 'export-failure' | 'feature-used' | 'error-recovered', data?: any): void {
    TelemetryAPI.trackCustomEvent('user-satisfaction', {
      event,
      data,
      sessionDurationMs: Date.now() - this.sessionStartTime,
      interactionCount: this.featureInteractions,
      errorCount: this.errorCount,
      timestamp: new Date().toISOString()
    });
  }

  /**
   * Initialize enhanced telemetry session
   */
  static initializeSession(): void {
    this.sessionStartTime = Date.now();
    this.pageViews = 1;
    this.featureInteractions = 0;
    this.errorCount = 0;
    this.lastActiveTime = new Date();
    this.sessionActions = [`${Date.now()}: session-started`];

    // Track session initialization
    TelemetryAPI.trackCustomEvent('session-initialized', {
      browserInfo: this.getBrowserInfo(),
      timestamp: new Date().toISOString()
    });

    // Set up periodic session summary sending
    setInterval(() => {
      this.sendSessionSummary();
    }, 5 * 60 * 1000); // Every 5 minutes

    // Send session summary on page unload
    window.addEventListener('beforeunload', () => {
      this.sendSessionSummary();
    });
  }

  /**
   * Track page view
   */
  static trackPageView(pageName: string): void {
    this.pageViews++;
    this.trackUserBehavior(`page-view-${pageName}`);
  }
}

// Convenience functions for common enhanced telemetry scenarios
export const EnhancedTelemetry = {
  // Session management
  initSession: () => EnhancedTelemetryService.initializeSession(),
  trackPageView: (page: string) => EnhancedTelemetryService.trackPageView(page),
  
  // User behavior
  trackUserAction: (action: string, context?: any) => EnhancedTelemetryService.trackUserBehavior(action, context),
  trackFeatureAdoption: (feature: string, isFirstTime: boolean) => EnhancedTelemetryService.trackFeatureAdoption(feature, isFirstTime),
  
  // Performance tracking
  trackApiCall: (endpoint: string, duration: number, success: boolean, error?: string) => 
    EnhancedTelemetryService.trackApiPerformance(endpoint, duration, success, error),
  trackPdfPerformance: (steps: PerformanceMetrics['pdfGenerationSteps'], itemCount: number, template: string, sizeKB: number) =>
    EnhancedTelemetryService.trackPdfGenerationPerformance(steps, itemCount, template, sizeKB),
  
  // Analytics
  analyzeWorkItems: (workItems: any[]) => EnhancedTelemetryService.analyzeWorkItemData(workItems),
  
  // Error tracking
  trackError: (error: Error, context: any) => EnhancedTelemetryService.trackEnhancedError(error, context),
  
  // User satisfaction
  trackSuccess: (data?: any) => EnhancedTelemetryService.trackUserSatisfaction('export-success', data),
  trackFailure: (data?: any) => EnhancedTelemetryService.trackUserSatisfaction('export-failure', data),
  trackFeatureUsed: (data?: any) => EnhancedTelemetryService.trackUserSatisfaction('feature-used', data)
} as const;
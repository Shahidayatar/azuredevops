# ELCA PDF Extension - Telemetry System

This folder contains a complete telemetry system for tracking usage analytics and performance metrics using Azure Application Insights. The system is designed to be:

- **Separate from main code** - No modifications to existing PDF generation logic
- **Privacy-focused** - Anonymizes sensitive data by default
- **Easy to integrate** - Simple API for adding telemetry to existing code
- **Production-ready** - Handles errors gracefully, batches data efficiently

## 📁 Folder Structure

```
src/telemetry/
├── config.ts                      # Application Insights configuration
├── index.ts                       # Main API and integration wrapper
├── integrationExample.ts          # Examples showing how to integrate
├── types/
│   └── index.ts                   # TypeScript interfaces and types
└── services/
    └── AppInsightsTelemetryService.ts  # Core telemetry service implementation
```

## 🚀 Quick Start

### 1. Initialize Telemetry (Once per extension load)

```typescript
import { TelemetryAPI } from './telemetry';

// In your main extension file
await TelemetryAPI.initialize();
```

### 2. Track PDF Generation (Wrap existing calls)

```typescript
import { TelemetryAPI } from './telemetry';

// Before calling your existing PDF generation:
const startTime = Date.now();

try {
  // Your existing PDF generation code - NO CHANGES NEEDED!
  await PdfGenerationService.generatePdf(options);
  
  // Track success
  TelemetryAPI.trackPdfGeneration({
    templateType: options.template.type,
    workItemType: workItemData.workItemType,
    workItemId: workItemData.id,
    exportMethod: 'context-menu', // or 'panel', 'hub', 'bulk-export'
    exportType: 'single', // or 'with-children', 'selected-items'
    includeComments: options.template.includeComments,
    includeAttachments: options.template.includeAttachments,
    includeLinks: options.template.includeLinks,
    selectedCustomFields: options.selectedCustomFields,
    generationTimeMs: Date.now() - startTime,
    projectName: workItemData.projectName,
    organizationName: workItemData.organizationName,
    success: true
  });
} catch (error) {
  // Track failure
  TelemetryAPI.trackPdfGeneration({
    // ... same properties as above ...
    success: false,
    errorType: 'pdf-generation-error',
    errorMessage: error.message
  });
  throw error; // Keep existing error handling
}
```

### 3. Track User Interactions

```typescript
import { QuickTelemetry } from './telemetry';

// When user opens PDF panel
QuickTelemetry.panelOpened('Bug');

// When user uses context menu
QuickTelemetry.contextMenuUsed('export-to-pdf', 'Task');

// When user selects template
QuickTelemetry.templateSelected('Internal', 'Feature');
```

## 📊 What Data is Tracked

### PDF Generation Metrics
- Template type used (Internal/External/Custom)
- Work item type (Bug, Task, Feature, etc.)
- Export method (context menu, panel, hub)
- Export options (comments, attachments, links)
- Custom fields selected
- Generation time and performance
- Success/failure rates
- Error types and messages

### User Behavior
- Feature usage patterns
- Template preferences
- Session duration
- Browser/device information

### Performance Monitoring
- PDF generation timing
- API response times
- Memory usage
- Error rates

### Privacy & Data Protection
- **User IDs are hashed** - No personal information stored
- **Project names are hashed** - Organizational data is anonymized
- **No work item content** - Only metadata is tracked
- **GDPR compliant** - Easy to disable or clear data

## 🔧 Configuration

### Environment Settings

Edit `src/telemetry/config.ts` to adjust settings:

```typescript
export const TELEMETRY_CONFIG = {
  enabled: true,                    // Enable/disable telemetry
  isDevelopment: false,            // Development mode (more logging)
  customDimensions: {
    extensionVersion: "4.0.8",     // Your extension version
    extensionId: "elcaInformatik.print-pdf-button",
    publisher: "elcaInformatik"
  }
};
```

### Privacy Settings

```typescript
export const PRIVACY_CONFIG = {
  collectsPersonalData: false,     // No PII collected
  collectsUsageData: true,         // Usage patterns tracked
  anonymizeUserIds: true,          // Hash user identifiers
  anonymizeProjectNames: true      // Hash project names
};
```

## 📈 Azure Application Insights Dashboard

Your telemetry data will appear in the Azure portal under your Application Insights resource:

### Custom Events to Look For:
- `PDF_Generated` - Each PDF generation
- `Template_Selected` - Template usage patterns
- `Custom_Fields_Selected` - Custom field usage
- `Extension_Loaded` - Extension usage frequency
- `Error_Occurred` - Error tracking

### Metrics to Monitor:
- `pdf_generation_time` - Performance trends
- `api_response_time` - Azure DevOps API performance
- Success/failure rates
- User adoption metrics

### Sample Queries (KQL):

```kql
// PDF Generation Success Rate
customEvents
| where name == "PDF_Generated"
| summarize TotalGenerations = count(), 
           SuccessfulGenerations = countif(customDimensions.success == "true")
| extend SuccessRate = (SuccessfulGenerations * 100.0) / TotalGenerations

// Most Popular Templates
customEvents
| where name == "Template_Selected"
| summarize count() by tostring(customDimensions.templateType)
| order by count_ desc

// Performance Over Time
customMetrics
| where name == "pdf_generation_time"
| summarize avg(value) by bin(timestamp, 1d)
| render timechart
```

## 🛠️ Integration Steps

### Step 1: One-Time Setup
1. ✅ **Already done** - Application Insights SDK installed
2. ✅ **Already done** - Configuration with your connection string
3. ✅ **Already done** - Telemetry service implemented

### Step 2: Add to Your Extension
1. **Initialize in main entry point:**
   ```typescript
   import { TelemetryAPI } from './telemetry';
   await TelemetryAPI.initialize();
   ```

2. **Wrap PDF generation calls:**
   ```typescript
   // See integrationExample.ts for complete examples
   ```

3. **Add user interaction tracking:**
   ```typescript
   import { QuickTelemetry } from './telemetry';
   QuickTelemetry.panelOpened();
   ```

### Step 3: Test and Validate
1. Enable development mode in config
2. Check browser console for telemetry logs
3. Verify data appears in Azure portal (may take 5-10 minutes)

## 🔍 Development and Debugging

### Enable Debug Mode
```typescript
// In config.ts
export const TELEMETRY_CONFIG = {
  isDevelopment: true,  // Enable console logging
  // ...
};
```

### Test Telemetry Locally
```typescript
import { TelemetryAPI } from './telemetry';

// Test basic functionality
await TelemetryAPI.initialize();
TelemetryAPI.trackCustomEvent('test_event', { test: 'data' });
```

### Disable for Development
```typescript
TelemetryAPI.setEnabled(false); // Completely disable telemetry
```

## 🚀 Deployment Checklist

Before releasing v1:

- [ ] Set `isDevelopment: false` in config
- [ ] Set `enableConsoleLogging: false` 
- [ ] Test telemetry with production Azure DevOps environment
- [ ] Verify data appears in Azure Application Insights
- [ ] Document privacy policy for users
- [ ] Add telemetry opt-out if required by organization

## 📝 Migration to Backend (Future)

This client-side implementation can easily be migrated to a backend service later:

1. **Keep the same API** - Your integration code won't change
2. **Swap the service** - Replace `AppInsightsTelemetryService` with an HTTP client
3. **Add backend endpoints** - Create Azure Functions to receive and process telemetry
4. **Enhanced features** - Add data validation, enrichment, and custom analytics

The separation of concerns in this design makes backend migration seamless.

## 🤝 Support

If you need help with telemetry integration:

1. Check `integrationExample.ts` for common patterns
2. Review Azure Application Insights documentation
3. Test with development mode enabled
4. Verify network connectivity to Azure endpoints

## 📄 Privacy Statement

This telemetry system:
- ✅ Does NOT collect work item content or sensitive data
- ✅ Anonymizes user and project identifiers
- ✅ Only tracks usage patterns and performance metrics
- ✅ Can be completely disabled by users
- ✅ Complies with standard privacy regulations

All collected data is used solely for improving the extension experience and performance.
import { 
  PdfTemplateType, 
  PdfTemplateConfig, 
  PdfFieldConfig,
  INTERNAL_TEMPLATE_FIELDS,
  EXTERNAL_TEMPLATE_FIELDS
} from './types';

/**
 * Field Configuration Service
 * Manages which fields are included in each PDF template type
 */
export class FieldConfigurationService {
  
  /**
   * Get the template configuration for a specific template type
   */
  static getTemplateConfig(templateType: PdfTemplateType): PdfTemplateConfig {
    switch (templateType) {
      case PdfTemplateType.INTERNAL:
        return this.getInternalTemplateConfig();
      case PdfTemplateType.EXTERNAL:
        return this.getExternalTemplateConfig();
      case PdfTemplateType.CUSTOM:
        return this.getCustomTemplateConfig();
      default:
        return this.getInternalTemplateConfig();
    }
  }

  /**
   * Internal template configuration - includes all fields for internal use
   */
  private static getInternalTemplateConfig(): PdfTemplateConfig {
    const fields: PdfFieldConfig[] = [
      // Header section
      {
        fieldName: INTERNAL_TEMPLATE_FIELDS.WORK_ITEM_ID,
        displayName: 'Work Item ID',
        isRequired: true,
        order: 1,
        section: 'header',
        renderType: 'link'
      },
      {
        fieldName: INTERNAL_TEMPLATE_FIELDS.TITLE,
        displayName: 'Title',
        isRequired: true,
        order: 2,
        section: 'header',
        renderType: 'text'
      },
      {
        fieldName: INTERNAL_TEMPLATE_FIELDS.STATE,
        displayName: 'State',
        isRequired: true,
        order: 3,
        section: 'header',
        renderType: 'text'
      },
      {
        fieldName: INTERNAL_TEMPLATE_FIELDS.ASSIGNED_TO,
        displayName: 'Assigned To',
        isRequired: false,
        order: 4,
        section: 'header',
        renderType: 'text'
      },
      
      // Metadata section
      {
        fieldName: INTERNAL_TEMPLATE_FIELDS.ITERATION_PATH,
        displayName: 'Iteration Path',
        isRequired: false,
        order: 5,
        section: 'metadata',
        renderType: 'text'
      },
      {
        fieldName: INTERNAL_TEMPLATE_FIELDS.AREA_PATH,
        displayName: 'Area Path',
        isRequired: false,
        order: 6,
        section: 'metadata',
        renderType: 'text'
      },
      {
        fieldName: INTERNAL_TEMPLATE_FIELDS.PRIORITY,
        displayName: 'Priority',
        isRequired: false,
        order: 7,
        section: 'metadata',
        renderType: 'text'
      },
      {
        fieldName: INTERNAL_TEMPLATE_FIELDS.TAGS,
        displayName: 'Tags',
        isRequired: false,
        order: 8,
        section: 'metadata',
        renderType: 'list'
      },
      
      // Content section
      {
        fieldName: INTERNAL_TEMPLATE_FIELDS.DESCRIPTION,
        displayName: 'Description',
        isRequired: false,
        order: 9,
        section: 'content',
        renderType: 'richText'
      },
      {
        fieldName: INTERNAL_TEMPLATE_FIELDS.ACCEPTANCE_CRITERIA,
        displayName: 'Acceptance Criteria',
        isRequired: false,
        order: 10,
        section: 'content',
        renderType: 'richText'
      },
      {
        fieldName: INTERNAL_TEMPLATE_FIELDS.REPRODUCTION_STEPS,
        displayName: 'Steps to Reproduce',
        isRequired: false,
        order: 11,
        section: 'content',
        renderType: 'richText'
      },
      
      // Additional metadata
      {
        fieldName: INTERNAL_TEMPLATE_FIELDS.CREATED_BY,
        displayName: 'Created By',
        isRequired: false,
        order: 12,
        section: 'metadata',
        renderType: 'text'
      },
      {
        fieldName: INTERNAL_TEMPLATE_FIELDS.CREATED_DATE,
        displayName: 'Created Date',
        isRequired: false,
        order: 13,
        section: 'metadata',
        renderType: 'date'
      },
      {
        fieldName: INTERNAL_TEMPLATE_FIELDS.CHANGED_BY,
        displayName: 'Changed By',
        isRequired: false,
        order: 14,
        section: 'metadata',
        renderType: 'text'
      },
      {
        fieldName: INTERNAL_TEMPLATE_FIELDS.CHANGED_DATE,
        displayName: 'Changed Date',
        isRequired: false,
        order: 15,
        section: 'metadata',
        renderType: 'date'
      }
    ];

    return {
      type: PdfTemplateType.INTERNAL,
      name: 'Internal',
      description: 'Complete work item information for internal use',
      fields: fields.sort((a, b) => a.order - b.order),
      includeAttachments: true,
      includeComments: true,
      includeLinks: true
    };
  }

  /**
   * External template configuration - limited fields for external sharing
   */
  private static getExternalTemplateConfig(): PdfTemplateConfig {
    const fields: PdfFieldConfig[] = [
      {
        fieldName: EXTERNAL_TEMPLATE_FIELDS.WORK_ITEM_ID,
        displayName: 'Work Item ID',
        isRequired: true,
        order: 1,
        section: 'header',
        renderType: 'text' // No link for external
      },
      {
        fieldName: EXTERNAL_TEMPLATE_FIELDS.TITLE,
        displayName: 'Title',
        isRequired: true,
        order: 2,
        section: 'header',
        renderType: 'text'
      },
      {
        fieldName: EXTERNAL_TEMPLATE_FIELDS.STATE,
        displayName: 'State',
        isRequired: true,
        order: 3,
        section: 'header',
        renderType: 'text'
      },
      {
        fieldName: EXTERNAL_TEMPLATE_FIELDS.PRIORITY,
        displayName: 'Priority',
        isRequired: false,
        order: 4,
        section: 'metadata',
        renderType: 'text'
      },
      {
        fieldName: EXTERNAL_TEMPLATE_FIELDS.DESCRIPTION,
        displayName: 'Description',
        isRequired: false,
        order: 5,
        section: 'content',
        renderType: 'richText'
      }
    ];

    return {
      type: PdfTemplateType.EXTERNAL,
      name: 'External',
      description: 'Limited work item information for external sharing',
      fields: fields.sort((a, b) => a.order - b.order),
      includeAttachments: false,
      includeComments: false,
      includeLinks: false
    };
  }

  /**
   * Custom template configuration - user can select fields
   */
  private static getCustomTemplateConfig(): PdfTemplateConfig {
    // Start with internal template fields but mark as non-required for custom selection
    const internalConfig = this.getInternalTemplateConfig();
    const customFields = internalConfig.fields.map(field => ({
      ...field,
      isRequired: field.fieldName === INTERNAL_TEMPLATE_FIELDS.WORK_ITEM_ID || 
                   field.fieldName === INTERNAL_TEMPLATE_FIELDS.TITLE // Only ID and Title are required
    }));

    return {
      type: PdfTemplateType.CUSTOM,
      name: 'Custom',
      description: 'Choose which fields to include in your PDF',
      fields: customFields,
      includeAttachments: false, // User can toggle
      includeComments: false,    // User can toggle
      includeLinks: false        // User can toggle
    };
  }

  /**
   * Get all available field names for a template type
   */
  static getTemplateFieldNames(templateType: PdfTemplateType): string[] {
    const config = this.getTemplateConfig(templateType);
    return config.fields.map(field => field.fieldName);
  }

  /**
   * Get required fields for a template type
   */
  static getRequiredFieldNames(templateType: PdfTemplateType): string[] {
    const config = this.getTemplateConfig(templateType);
    return config.fields
      .filter(field => field.isRequired)
      .map(field => field.fieldName);
  }

  /**
   * Get fields grouped by section
   */
  static getFieldsBySection(templateType: PdfTemplateType): Map<string, PdfFieldConfig[]> {
    const config = this.getTemplateConfig(templateType);
    const sectionMap = new Map<string, PdfFieldConfig[]>();

    config.fields.forEach(field => {
      const section = field.section;
      if (!sectionMap.has(section)) {
        sectionMap.set(section, []);
      }
      sectionMap.get(section)!.push(field);
    });

    // Sort fields within each section by order
    sectionMap.forEach(fields => {
      fields.sort((a, b) => a.order - b.order);
    });

    return sectionMap;
  }

  /**
   * Get all available templates for the dropdown
   */
  static getAvailableTemplates(): Array<{ value: PdfTemplateType; label: string; description: string }> {
    return [
      {
        value: PdfTemplateType.INTERNAL,
        label: 'Internal',
        description: 'Complete information for internal use'
      },
      {
        value: PdfTemplateType.EXTERNAL,
        label: 'External',
        description: 'Limited information for external sharing'
      },
      {
        value: PdfTemplateType.CUSTOM,
        label: 'Custom',
        description: 'Choose your own fields'
      }
    ];
  }
}

import * as SDK from "azure-devops-extension-sdk";
import { TemplateStorageService } from "./features/work-items/templateStorageService";
import { PdfTemplateType } from "./features/work-items/types";

SDK.init();

SDK.ready().then(async () => {
  // Get DOM elements
  const templateCards = document.querySelectorAll('.template-card');
  const customTemplateSection = document.getElementById('customTemplateSection')!;
  const customTemplateSelect = document.getElementById('customTemplateSelect') as HTMLSelectElement;
  const noTemplatesMessage = document.getElementById('noTemplatesMessage')!;
  const templateSelectContainer = document.getElementById('templateSelectContainer')!;
  const exportButton = document.getElementById('exportButton') as HTMLButtonElement;
  const cancelButton = document.getElementById('cancelButton') as HTMLButtonElement;
  
  // State
  let selectedTemplate: PdfTemplateType | null = null;
  let selectedCustomTemplateId: string | null = null;
  
  // Load custom templates
  loadCustomTemplates();
  
  // Template card click handlers
  templateCards.forEach(card => {
    card.addEventListener('click', () => {
      const templateType = card.getAttribute('data-template') as string;
      
      // Remove selected class from all cards
      templateCards.forEach(c => c.classList.remove('selected'));
      
      // Add selected class to clicked card
      card.classList.add('selected');
      
      // Update selected template
      if (templateType === 'internal') {
        selectedTemplate = PdfTemplateType.INTERNAL;
      } else if (templateType === 'external') {
        selectedTemplate = PdfTemplateType.EXTERNAL;
      } else if (templateType === 'custom') {
        selectedTemplate = PdfTemplateType.CUSTOM;
      }
      
      // Show/hide custom template section
      if (templateType === 'custom') {
        customTemplateSection.classList.add('visible');
        // Enable export button only if a custom template is selected
        exportButton.disabled = !selectedCustomTemplateId;
      } else {
        customTemplateSection.classList.remove('visible');
        exportButton.disabled = false;
      }
    });
  });
  
  // Custom template dropdown change handler
  customTemplateSelect.addEventListener('change', (e) => {
    const target = e.target as HTMLSelectElement;
    selectedCustomTemplateId = target.value || null;
    // Enable export button if a custom template is selected
    exportButton.disabled = !selectedCustomTemplateId;
  });
  
  // Export button click handler
  exportButton.addEventListener('click', async () => {
    if (!selectedTemplate) return;
    
    // Show generating state
    exportButton.textContent = 'Generating PDF...';
    exportButton.disabled = true;
    cancelButton.disabled = true;
    
    // Save selection to localStorage
    localStorage.setItem('pdf-template-selection', JSON.stringify({
      templateType: selectedTemplate,
      customTemplateId: selectedCustomTemplateId,
      timestamp: Date.now()
    }));
    
    // Wait for completion signal or timeout
    const waitForCompletion = new Promise<void>((resolve) => {
      let attempts = 0;
      const maxAttempts = 300; // 30 seconds max
      
      const checkInterval = setInterval(() => {
        attempts++;
        const completed = localStorage.getItem('pdf-generation-complete');
        
        if (completed) {
          clearInterval(checkInterval);
          localStorage.removeItem('pdf-generation-complete');
          resolve();
        } else if (attempts >= maxAttempts) {
          clearInterval(checkInterval);
          resolve();
        }
      }, 100);
    });
    
    await waitForCompletion;
    
    // Close dialog
    const config = SDK.getConfiguration();
    if (config && config.dialog) {
      config.dialog.close();
    }
  });
  
  // Cancel button click handler
  cancelButton.addEventListener('click', () => {
    const config = SDK.getConfiguration();
    if (config && config.dialog) {
      config.dialog.close();
    }
  });
  
  async function loadCustomTemplates() {
    try {
      const storageService = new TemplateStorageService();
      const customTemplates = await storageService.getSavedTemplates();
      
      if (customTemplates.length > 0) {
        templateSelectContainer.style.display = 'block';
        noTemplatesMessage.style.display = 'none';
        
        customTemplateSelect.innerHTML = '<option value="">-- Select a template --</option>';
        
        customTemplates.forEach((template: any) => {
          const option = document.createElement('option');
          option.value = template.id;
          option.textContent = template.name;
          customTemplateSelect.appendChild(option);
        });
      } else {
        templateSelectContainer.style.display = 'none';
        noTemplatesMessage.style.display = 'block';
      }
    } catch (error) {
      templateSelectContainer.style.display = 'none';
      noTemplatesMessage.style.display = 'block';
    }
  }
});

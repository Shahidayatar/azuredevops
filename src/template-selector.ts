import * as SDK from "azure-devops-extension-sdk";
import { PdfTemplateType } from "./features/work-items/types";

SDK.init();

SDK.ready().then(async () => {
  // Get DOM elements
  const templateCards = document.querySelectorAll('.template-card');
  const exportButton = document.getElementById('exportButton') as HTMLButtonElement;
  const cancelButton = document.getElementById('cancelButton') as HTMLButtonElement;
  
  // State
  let selectedTemplate: PdfTemplateType | null = null;
  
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
      }
      
      // Enable export button
      exportButton.disabled = false;
    });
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
      customTemplateId: null,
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
});

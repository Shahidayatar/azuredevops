import * as SDK from "azure-devops-extension-sdk";
import { PdfTemplateType } from "./features/work-items/types";

SDK.init();

SDK.ready().then(async () => {
  // Get DOM elements
  const templateCards = document.querySelectorAll('.template-card');
  const exportButton = document.getElementById('exportButton') as HTMLButtonElement;
  const cancelButton = document.getElementById('cancelButton') as HTMLButtonElement;
  const warningSection = document.getElementById('warningSection') as HTMLDivElement;
  const warningMessage = document.getElementById('warningMessage') as HTMLSpanElement;
  const templateSelection = document.getElementById('templateSelection') as HTMLDivElement;
  const progressSection = document.getElementById('progressSection') as HTMLDivElement;
  const progressMessage = document.getElementById('progressMessage') as HTMLDivElement;
  const progressDetails = document.getElementById('progressDetails') as HTMLDivElement;
  
  // Check if we need to show warning for large export
  const itemCountStr = localStorage.getItem('pdf-export-item-count');
  if (itemCountStr) {
    const itemCount = parseInt(itemCountStr, 10);
    if (itemCount > 7) {
      warningSection.classList.add('visible');
      warningMessage.textContent = `You are about to export ${itemCount} work items. This may take some time and will generate a large PDF file.`;
    }
    localStorage.removeItem('pdf-export-item-count');
  }
  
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
    
    // Hide template selection, show progress
    templateSelection.style.display = 'none';
    warningSection.style.display = 'none';
    progressSection.classList.add('visible');
    
    // Save selection to localStorage
    localStorage.setItem('pdf-template-selection', JSON.stringify({
      templateType: selectedTemplate,
      customTemplateId: null,
      timestamp: Date.now()
    }));
    
    // Wait for completion signal and update progress
    const waitForCompletion = new Promise<void>((resolve) => {
      let attempts = 0;
      const maxAttempts = 6000; // 10 minutes max (for large exports)
      
      const checkInterval = setInterval(() => {
        attempts++;
        
        // Check for progress updates
        const progressData = localStorage.getItem('pdf-generation-progress');
        if (progressData) {
          try {
            const progress = JSON.parse(progressData);
            if (progress.message) {
              progressMessage.textContent = progress.message;
            }
            if (progress.details) {
              progressDetails.textContent = progress.details;
            }
          } catch (e) {
            // Ignore parse errors
          }
        }
        
        // Check for completion
        const completed = localStorage.getItem('pdf-generation-complete');
        if (completed) {
          clearInterval(checkInterval);
          localStorage.removeItem('pdf-generation-complete');
          localStorage.removeItem('pdf-generation-progress');
          resolve();
        } else if (attempts >= maxAttempts) {
          clearInterval(checkInterval);
          localStorage.removeItem('pdf-generation-progress');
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

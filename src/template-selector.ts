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
  const loadingSection = document.getElementById('loadingSection') as HTMLDivElement;
  const loadingMessage = document.getElementById('loadingMessage') as HTMLDivElement;
  const loadingDetails = document.getElementById('loadingDetails') as HTMLDivElement;
  const templateSelection = document.getElementById('templateSelection') as HTMLDivElement;
  const progressSection = document.getElementById('progressSection') as HTMLDivElement;
  const progressMessage = document.getElementById('progressMessage') as HTMLDivElement;
  const progressDetails = document.getElementById('progressDetails') as HTMLDivElement;
  
  // Check if we need to fetch children count in background
  const parentIdStr = localStorage.getItem('pdf-export-parent-id');
  if (parentIdStr) {
    // Show loading state
    loadingSection.classList.add('visible');
    templateSelection.style.display = 'none';
    loadingMessage.textContent = 'Counting work items...';
    loadingDetails.textContent = 'Please wait while we determine the export size. Large exports (>80 pages) will be automatically split into multiple PDFs.';
    
    // Fetch children count in background
    const parentId = parseInt(parentIdStr, 10);
    fetchChildrenCount(parentId).then(count => {
      // Hide loading, show templates
      loadingSection.classList.remove('visible');
      templateSelection.style.display = 'block';
      
      // Store count for later use
      localStorage.setItem('pdf-export-item-count', count.toString());
      
      // Show warning with detailed information
      const childrenCount = count - 1; // Subtract parent
      warningSection.classList.add('visible');
      
      // Create message based on whether there are children
      let countMessage = '';
      if (childrenCount === 0) {
        countMessage = `<strong>1 parent work item</strong> (no children)`;
      } else if (childrenCount === 1) {
        countMessage = `<strong>1 child + 1 parent = ${count} total work items</strong>`;
      } else {
        countMessage = `<strong>${childrenCount} children + 1 parent = ${count} total work items</strong>`;
      }
      
      if (count >= 20) {
        warningMessage.innerHTML = `
          You are about to export ${countMessage}.<br><br>
          Due to browser limitations, if the PDF becomes too large (>80 pages), 
          it will be <strong>automatically split into multiple PDF files</strong> that will download one after another.<br><br>
          You will see live progress showing which PDF part is being generated.
        `;
      } else if (count > 7) {
        warningMessage.innerHTML = `
          You are about to export ${countMessage}.<br>
          This may take some time and will generate a large PDF file.
        `;
      } else {
        warningMessage.innerHTML = `
          You are about to export ${countMessage}.
        `;
      }
      
      localStorage.setItem('pdf-export-loading-complete', 'true');
    }).catch(error => {
      console.error('Failed to fetch children count:', error);
      // Still show template selection even if count fails
      loadingSection.classList.remove('visible');
      templateSelection.style.display = 'block';
      warningSection.classList.add('visible');
      warningMessage.textContent = 'Unable to determine item count. The export may include parent and all children.';
      localStorage.setItem('pdf-export-loading-complete', 'true');
    });
  } else {
    // Regular flow: check if item count is already known
    const itemCountStr = localStorage.getItem('pdf-export-item-count');
    if (itemCountStr) {
      const itemCount = parseInt(itemCountStr, 10);
      warningSection.classList.add('visible');
      
      if (itemCount >= 20) {
        warningMessage.innerHTML = `
          <strong>You selected ${itemCount} work items.</strong><br><br>
          Due to browser limitations, if the PDF becomes too large (>80 pages), 
          it will be <strong>automatically split into multiple PDF files</strong> that will download one after another.<br><br>
          You will see live progress showing which PDF part is being generated.
        `;
      } else if (itemCount > 7) {
        warningMessage.innerHTML = `
          You are about to export <strong>${itemCount} work items</strong>.<br>
          This may take some time and will generate a large PDF file.
        `;
      }
      localStorage.removeItem('pdf-export-item-count');
    }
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

/**
 * Fetch children count for a parent work item
 */
async function fetchChildrenCount(parentWorkItemId: number): Promise<number> {
  try {
    const token = await SDK.getAccessToken();
    const host = await SDK.getHost();
    const hostUrl = host.name.startsWith('http') ? host.name : `https://${host.name}/`;
    
    // Query for child work items using WIQL
    const wiqlQuery = {
      query: `SELECT [System.Id] FROM WorkItemLinks WHERE ([Source].[System.Id] = ${parentWorkItemId}) AND ([System.Links.LinkType] = 'System.LinkTypes.Hierarchy-Forward') MODE (Recursive)`
    };
    
    const response = await fetch(`${hostUrl}_apis/wit/wiql?api-version=6.0`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(wiqlQuery)
    });
    
    if (!response.ok) {
      throw new Error(`Failed to fetch children: ${response.statusText}`);
    }
    
    const result = await response.json();
    
    // Count includes parent + all children
    const childCount = result.workItemRelations ? result.workItemRelations.length : 1;
    return childCount;
  } catch (error) {
    console.error('Error fetching children count:', error);
    // Return 1 (just parent) if fetch fails
    return 1;
  }
}

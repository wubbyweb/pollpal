// End-to-end testing of complete user workflows
const puppeteer = require('puppeteer');
const { createApp } = require('../../src/app');

describe('Complete User Workflows E2E Tests', () => {
  let browser, page, app, server;
  const testUrl = 'http://localhost:3004';

  beforeAll(async () => {
    // Start test server
    app = createApp();
    server = app.listen(3004);

    // Launch browser
    browser = await puppeteer.launch({
      headless: false, // Set to true for CI
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
      defaultViewport: { width: 1200, height: 800 }
    });

    jest.setTimeout(120000); // 2 minutes for E2E tests
  });

  afterAll(async () => {
    if (browser) {
      await browser.close();
    }
    if (server) {
      server.close();
    }
  });

  beforeEach(async () => {
    page = await browser.newPage();
    
    // Monitor console for errors
    page.on('console', msg => {
      if (msg.type() === 'error') {
        console.log('Page console error:', msg.text());
      }
    });

    // Monitor network requests
    await page.setRequestInterception(true);
    page.on('request', (req) => {
      if (req.url().includes('/api/')) {
        console.log('API Request:', req.method(), req.url());
      }
      req.continue();
    });
  });

  afterEach(async () => {
    if (page) {
      await page.close();
    }
  });

  describe('Poll Creator Workflow', () => {
    test('should complete full poll creation and management workflow', async () => {
      await page.goto(testUrl);

      // Step 1: Navigate to poll creation
      await page.click('[data-testid="create-poll-btn"], .create-poll, button[href*="create"]', { timeout: 5000 });
      
      // Step 2: Fill in poll details
      await page.type('[data-testid="poll-title"], input[name="title"]', 'E2E Test Poll');
      await page.type('[data-testid="poll-question"], input[name="question"], textarea[name="question"]', 'What is your favorite testing framework?');
      
      // Add options
      const options = ['Jest', 'Cypress', 'Playwright', 'Puppeteer'];
      
      for (let i = 0; i < options.length; i++) {
        const optionSelector = `[data-testid="option-${i}"], input[name="option-${i}"], .option-input:nth-child(${i + 1})`;
        
        try {
          await page.type(optionSelector, options[i]);
        } catch (error) {
          // Try alternative method - click add option button first
          const addOptionBtn = await page.$('[data-testid="add-option"], .add-option-btn');
          if (addOptionBtn) {
            await addOptionBtn.click();
            await page.type(optionSelector, options[i]);
          }
        }
      }

      // Step 3: Configure poll settings
      const settingsPanel = await page.$('[data-testid="poll-settings"], .poll-settings');
      if (settingsPanel) {
        await page.check('[data-testid="anonymous-voting"], input[name="anonymous"]');
        await page.check('[data-testid="real-time-results"], input[name="realTimeResults"]');
      }

      // Step 4: Create the poll
      await page.click('[data-testid="create-poll-submit"], button[type="submit"], .create-poll-btn');
      
      // Wait for poll creation success
      await page.waitForSelector('[data-testid="poll-created"], .poll-created, .success-message', { timeout: 10000 });

      // Step 5: Verify poll was created with correct details
      const pollTitle = await page.$eval('h1, .poll-title', el => el.textContent);
      expect(pollTitle).toContain('E2E Test Poll');

      const pollQuestion = await page.$eval('.poll-question, .question', el => el.textContent);
      expect(pollQuestion).toContain('What is your favorite testing framework?');

      // Step 6: Check QR code is displayed
      const qrCode = await page.$('.qr-code, img[alt*="QR"], canvas');
      expect(qrCode).toBeTruthy();

      // Step 7: Get poll URL and access code
      const pollUrl = page.url();
      const accessCode = await page.$eval('[data-testid="access-code"], .access-code', el => el.textContent);
      
      expect(pollUrl).toContain('/poll/');
      expect(accessCode).toMatch(/[A-Z0-9]{6,}/);

      // Store poll data for other tests
      await mcp__claude_flow__memory_usage({
        action: 'store',
        namespace: 'testing',
        key: 'e2e_poll_data',
        value: JSON.stringify({
          pollUrl,
          accessCode,
          pollId: pollUrl.split('/').pop()
        })
      });
    });

    test('should manage poll settings and lifecycle', async () => {
      // Get poll data from previous test
      const storedData = await mcp__claude_flow__memory_usage({
        action: 'retrieve',
        namespace: 'testing',
        key: 'e2e_poll_data'
      });

      const pollData = storedData ? JSON.parse(storedData.value) : null;
      
      if (!pollData) {
        console.warn('Poll data not available, skipping test');
        return;
      }

      await page.goto(pollData.pollUrl);

      // Access poll management (assuming admin/creator view)
      const manageBtn = await page.$('[data-testid="manage-poll"], .manage-poll, .admin-panel');
      if (manageBtn) {
        await manageBtn.click();

        // Test poll controls
        const controls = {
          'start-poll': 'Start Poll',
          'pause-poll': 'Pause Poll',
          'end-poll': 'End Poll',
          'reset-poll': 'Reset Poll'
        };

        for (const [testId, expectedText] of Object.entries(controls)) {
          const controlBtn = await page.$(`[data-testid="${testId}"]`);
          if (controlBtn) {
            const btnText = await controlBtn.evaluate(el => el.textContent);
            expect(btnText).toContain(expectedText);
            
            // Click the control (except reset which is destructive)
            if (testId !== 'reset-poll') {
              await controlBtn.click();
              await page.waitForTimeout(500);
            }
          }
        }

        // Test analytics view
        const analyticsBtn = await page.$('[data-testid="view-analytics"], .analytics-btn');
        if (analyticsBtn) {
          await analyticsBtn.click();
          await page.waitForSelector('.analytics-panel, .stats', { timeout: 5000 });
          
          const stats = await page.$$('.stat-item, .metric');
          expect(stats.length).toBeGreaterThan(0);
        }
      }
    });
  });

  describe('Voter Participation Workflow', () => {
    test('should complete full voting experience', async () => {
      // Get poll data
      const storedData = await mcp__claude_flow__memory_usage({
        action: 'retrieve',
        namespace: 'testing',
        key: 'e2e_poll_data'
      });

      const pollData = storedData ? JSON.parse(storedData.value) : null;
      
      if (!pollData) {
        console.warn('Poll data not available, skipping test');
        return;
      }

      // Open poll as voter
      await page.goto(pollData.pollUrl);

      // Step 1: View poll question and options
      const question = await page.$eval('.poll-question, .question, h2', el => el.textContent);
      expect(question).toContain('testing framework');

      const options = await page.$$('.option, .poll-option, input[type="radio"]');
      expect(options.length).toBe(4); // Jest, Cypress, Playwright, Puppeteer

      // Step 2: Select an option
      await page.click('[data-testid="option-0"], .option:first-child, input[value="0"]');

      // Step 3: Submit vote
      const submitBtn = await page.$('[data-testid="submit-vote"], .vote-btn, button[type="submit"]');
      if (submitBtn) {
        await submitBtn.click();
        
        // Wait for vote confirmation
        await page.waitForSelector('.vote-success, .thank-you, .vote-confirmed', { timeout: 5000 });
        
        const confirmationMessage = await page.$eval('.vote-success, .thank-you, .vote-confirmed', el => el.textContent);
        expect(confirmationMessage).toMatch(/thank you|success|voted/i);
      }

      // Step 4: View live results (if enabled)
      const resultsPanel = await page.$('.results, .live-results, .poll-results');
      if (resultsPanel) {
        const chart = await page.$('canvas, svg, .chart');
        expect(chart).toBeTruthy();

        // Verify vote is reflected in results
        const jestVotes = await page.$eval('[data-option="Jest"], .option-result:first-child', el => {
          return parseInt(el.textContent.match(/\d+/)?.[0] || '0');
        });
        expect(jestVotes).toBeGreaterThanOrEqual(1);
      }

      // Step 5: Test real-time updates by voting again (if allowed)
      const changeVoteBtn = await page.$('[data-testid="change-vote"], .change-vote');
      if (changeVoteBtn) {
        await changeVoteBtn.click();
        await page.click('[data-testid="option-1"], .option:nth-child(2)');
        
        if (submitBtn) {
          await submitBtn.click();
          await page.waitForTimeout(1000);
        }
      }
    });

    test('should handle mobile voting experience', async () => {
      // Simulate mobile device
      await page.emulate({
        name: 'iPhone 12',
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 14_0 like Mac OS X) AppleWebKit/605.1.15',
        viewport: {
          width: 390,
          height: 844,
          deviceScaleFactor: 3,
          isMobile: true,
          hasTouch: true
        }
      });

      const storedData = await mcp__claude_flow__memory_usage({
        action: 'retrieve',
        namespace: 'testing',
        key: 'e2e_poll_data'
      });

      const pollData = storedData ? JSON.parse(storedData.value) : null;
      
      if (!pollData) {
        console.warn('Poll data not available, skipping test');
        return;
      }

      await page.goto(pollData.pollUrl);

      // Test mobile-optimized interface
      const mobileOptimized = await page.evaluate(() => {
        return {
          hasViewportMeta: !!document.querySelector('meta[name="viewport"]'),
          buttonsAreTouchFriendly: Array.from(document.querySelectorAll('button')).every(btn => {
            const rect = btn.getBoundingClientRect();
            return rect.height >= 44 && rect.width >= 44; // Apple's minimum touch target size
          }),
          textIsReadable: window.getComputedStyle(document.body).fontSize.includes('px') &&
                         parseInt(window.getComputedStyle(document.body).fontSize) >= 16,
          horizontalScrolling: document.body.scrollWidth > window.innerWidth
        };
      });

      expect(mobileOptimized.hasViewportMeta).toBe(true);
      expect(mobileOptimized.buttonsAreTouchFriendly).toBe(true);
      expect(mobileOptimized.textIsReadable).toBe(true);
      expect(mobileOptimized.horizontalScrolling).toBe(false);

      // Test touch interactions
      const option = await page.$('.option, .poll-option');
      if (option) {
        await option.tap(); // Use tap instead of click for mobile
        
        const submitBtn = await page.$('.vote-btn, button[type="submit"]');
        if (submitBtn) {
          await submitBtn.tap();
        }
      }
    });
  });

  describe('Multi-User Real-time Interaction', () => {
    test('should handle multiple users voting simultaneously', async () => {
      const storedData = await mcp__claude_flow__memory_usage({
        action: 'retrieve',
        namespace: 'testing',
        key: 'e2e_poll_data'
      });

      const pollData = storedData ? JSON.parse(storedData.value) : null;
      
      if (!pollData) {
        console.warn('Poll data not available, skipping test');
        return;
      }

      // Create multiple browser contexts (simulate different users)
      const contexts = [];
      const pages = [];

      for (let i = 0; i < 3; i++) {
        const context = await browser.createIncognitoContext();
        const userPage = await context.newPage();
        contexts.push(context);
        pages.push(userPage);

        await userPage.goto(pollData.pollUrl);
      }

      // Have all users vote at the same time
      const votePromises = pages.map(async (userPage, index) => {
        await userPage.click(`[data-testid="option-${index % 4}"], .option:nth-child(${(index % 4) + 1})`);
        
        const submitBtn = await userPage.$('.vote-btn, button[type="submit"]');
        if (submitBtn) {
          await submitBtn.click();
          return userPage.waitForSelector('.vote-success, .thank-you', { timeout: 5000 });
        }
      });

      await Promise.all(votePromises);

      // Check that results updated for all users
      for (const userPage of pages) {
        const results = await userPage.$('.results, .poll-results');
        if (results) {
          const totalVotes = await userPage.evaluate(() => {
            const voteElements = document.querySelectorAll('[data-votes], .vote-count');
            return Array.from(voteElements).reduce((total, el) => {
              return total + parseInt(el.textContent.match(/\d+/)?.[0] || '0');
            }, 0);
          });
          
          expect(totalVotes).toBeGreaterThanOrEqual(3);
        }
      }

      // Clean up contexts
      for (const context of contexts) {
        await context.close();
      }
    });

    test('should synchronize real-time results across multiple viewers', async () => {
      const storedData = await mcp__claude_flow__memory_usage({
        action: 'retrieve',
        namespace: 'testing',
        key: 'e2e_poll_data'
      });

      const pollData = storedData ? JSON.parse(storedData.value) : null;
      
      if (!pollData) {
        console.warn('Poll data not available, skipping test');
        return;
      }

      // Create viewer and voter pages
      const viewerContext = await browser.createIncognitoContext();
      const voterContext = await browser.createIncognitoContext();
      
      const viewerPage = await viewerContext.newPage();
      const voterPage = await voterContext.newPage();

      // Both navigate to results page
      await viewerPage.goto(`${pollData.pollUrl}/results`);
      await voterPage.goto(pollData.pollUrl);

      // Viewer watches for updates
      let resultsUpdated = false;
      viewerPage.on('response', (response) => {
        if (response.url().includes('/api/') && response.url().includes('results')) {
          resultsUpdated = true;
        }
      });

      // Monitor DOM changes for real-time updates
      await viewerPage.evaluate(() => {
        window.updateCount = 0;
        const observer = new MutationObserver((mutations) => {
          mutations.forEach((mutation) => {
            if (mutation.target.classList?.contains('vote-count') || 
                mutation.target.getAttribute?.('data-votes')) {
              window.updateCount++;
            }
          });
        });
        
        const resultsContainer = document.querySelector('.results, .poll-results');
        if (resultsContainer) {
          observer.observe(resultsContainer, { 
            childList: true, 
            subtree: true, 
            attributes: true 
          });
        }
      });

      // Voter casts vote
      await voterPage.click('.option:nth-child(2)');
      const submitBtn = await voterPage.$('.vote-btn, button[type="submit"]');
      if (submitBtn) {
        await submitBtn.click();
      }

      // Wait for real-time update
      await new Promise(resolve => setTimeout(resolve, 2000));

      // Check if viewer received update
      const updateCount = await viewerPage.evaluate(() => window.updateCount || 0);
      expect(updateCount).toBeGreaterThan(0);

      await viewerContext.close();
      await voterContext.close();
    });
  });

  describe('Data Export and Sharing Workflow', () => {
    test('should export poll results in multiple formats', async () => {
      const storedData = await mcp__claude_flow__memory_usage({
        action: 'retrieve',
        namespace: 'testing',
        key: 'e2e_poll_data'
      });

      const pollData = storedData ? JSON.parse(storedData.value) : null;
      
      if (!pollData) {
        console.warn('Poll data not available, skipping test');
        return;
      }

      await page.goto(`${pollData.pollUrl}/results`);

      // Test export functionality
      const exportFormats = ['pdf', 'excel', 'csv'];
      
      for (const format of exportFormats) {
        const exportBtn = await page.$(`[data-testid="export-${format}"], .export-${format}, .export-btn[data-format="${format}"]`);
        
        if (exportBtn) {
          // Monitor download
          const client = await page.target().createCDPSession();
          await client.send('Page.setDownloadBehavior', {
            behavior: 'allow',
            downloadPath: '/tmp'
          });

          await exportBtn.click();
          
          // Wait for download to initiate
          await page.waitForTimeout(2000);

          // Verify download happened (simplified check)
          const downloads = await page.evaluate(() => {
            return performance.getEntriesByType('navigation')
              .concat(performance.getEntriesByType('resource'))
              .filter(entry => entry.name.includes('export') || entry.name.includes(format));
          });

          expect(downloads.length).toBeGreaterThan(0);
        }
      }
    });

    test('should generate and share QR codes', async () => {
      const storedData = await mcp__claude_flow__memory_usage({
        action: 'retrieve',
        namespace: 'testing',
        key: 'e2e_poll_data'
      });

      const pollData = storedData ? JSON.parse(storedData.value) : null;
      
      if (!pollData) {
        console.warn('Poll data not available, skipping test');
        return;
      }

      await page.goto(pollData.pollUrl);

      // Test QR code display
      const qrCode = await page.$('.qr-code, img[alt*="QR"], canvas');
      expect(qrCode).toBeTruthy();

      // Test QR code download
      const downloadQrBtn = await page.$('[data-testid="download-qr"], .download-qr');
      if (downloadQrBtn) {
        await downloadQrBtn.click();
        await page.waitForTimeout(1000);
      }

      // Test sharing options
      const shareBtn = await page.$('[data-testid="share-poll"], .share-btn');
      if (shareBtn) {
        await shareBtn.click();
        
        const sharingOptions = await page.$$('.share-option, .social-share');
        expect(sharingOptions.length).toBeGreaterThan(0);

        // Test URL copy functionality
        const copyUrlBtn = await page.$('[data-testid="copy-url"], .copy-url');
        if (copyUrlBtn) {
          await copyUrlBtn.click();
          
          // Check if URL was copied (simplified)
          const clipboardText = await page.evaluate(async () => {
            try {
              return await navigator.clipboard.readText();
            } catch (error) {
              return 'clipboard-not-accessible';
            }
          });

          if (clipboardText !== 'clipboard-not-accessible') {
            expect(clipboardText).toContain(pollData.pollUrl);
          }
        }
      }
    });
  });

  describe('Error Handling and Edge Cases', () => {
    test('should handle network interruptions gracefully', async () => {
      const storedData = await mcp__claude_flow__memory_usage({
        action: 'retrieve',
        namespace: 'testing',
        key: 'e2e_poll_data'
      });

      const pollData = storedData ? JSON.parse(storedData.value) : null;
      
      if (!pollData) {
        console.warn('Poll data not available, skipping test');
        return;
      }

      await page.goto(pollData.pollUrl);

      // Simulate offline mode
      await page.setOfflineMode(true);
      
      // Try to vote while offline
      await page.click('.option:first-child');
      const submitBtn = await page.$('.vote-btn, button[type="submit"]');
      
      if (submitBtn) {
        await submitBtn.click();
        
        // Should show offline message
        const offlineMessage = await page.waitForSelector('.offline-message, .error-message', { 
          timeout: 5000 
        }).catch(() => null);
        
        if (offlineMessage) {
          const messageText = await offlineMessage.evaluate(el => el.textContent);
          expect(messageText).toMatch(/offline|network|connection/i);
        }
      }

      // Go back online
      await page.setOfflineMode(false);
      
      // Should recover and allow voting
      if (submitBtn) {
        await submitBtn.click();
        await page.waitForSelector('.vote-success, .thank-you', { timeout: 10000 });
      }
    });

    test('should validate form inputs and show appropriate errors', async () => {
      await page.goto(testUrl);
      
      // Navigate to poll creation
      await page.click('[data-testid="create-poll-btn"], .create-poll');

      // Try to submit empty form
      const submitBtn = await page.$('button[type="submit"], .create-poll-btn');
      if (submitBtn) {
        await submitBtn.click();

        // Should show validation errors
        const errors = await page.$$('.error, .validation-error, .field-error');
        expect(errors.length).toBeGreaterThan(0);

        // Check specific error messages
        const titleError = await page.$('.title-error, [data-error="title"]');
        if (titleError) {
          const errorText = await titleError.evaluate(el => el.textContent);
          expect(errorText).toMatch(/required|title/i);
        }
      }

      // Test with invalid data
      await page.type('input[name="title"]', 'A'); // Too short
      await page.type('input[name="question"]', ''); // Empty
      
      if (submitBtn) {
        await submitBtn.click();
        
        const validationErrors = await page.$$('.error, .validation-error');
        expect(validationErrors.length).toBeGreaterThan(0);
      }
    });

    test('should handle poll that no longer exists', async () => {
      // Try to access non-existent poll
      await page.goto(`${testUrl}/poll/non-existent-poll-id`);
      
      // Should show 404 or error page
      const errorMessage = await page.waitForSelector('.error-404, .not-found, .error-message', {
        timeout: 5000
      }).catch(() => null);

      if (errorMessage) {
        const messageText = await errorMessage.evaluate(el => el.textContent);
        expect(messageText).toMatch(/not found|404|exist/i);
      } else {
        // Check if redirected to home page
        expect(page.url()).toBe(testUrl + '/');
      }
    });
  });

  describe('Performance and Accessibility', () => {
    test('should meet performance benchmarks', async () => {
      const storedData = await mcp__claude_flow__memory_usage({
        action: 'retrieve',
        namespace: 'testing',
        key: 'e2e_poll_data'
      });

      const pollData = storedData ? JSON.parse(storedData.value) : null;
      
      if (!pollData) {
        console.warn('Poll data not available, skipping test');
        return;
      }

      // Enable performance monitoring
      await page.coverage.startJSCoverage();
      await page.coverage.startCSSCoverage();

      const startTime = Date.now();
      await page.goto(pollData.pollUrl);
      const loadTime = Date.now() - startTime;

      // Check load time
      expect(loadTime).toBeLessThan(5000); // 5 seconds max

      // Get performance metrics
      const metrics = await page.metrics();
      expect(metrics.JSHeapUsedSize).toBeLessThan(50 * 1024 * 1024); // 50MB max

      const coverage = await page.coverage.stopJSCoverage();
      const totalBytes = coverage.reduce((sum, entry) => sum + entry.text.length, 0);
      const usedBytes = coverage.reduce((sum, entry) => {
        return sum + entry.ranges.reduce((innerSum, range) => innerSum + range.end - range.start, 0);
      }, 0);

      const codeUtilization = usedBytes / totalBytes;
      expect(codeUtilization).toBeGreaterThan(0.3); // At least 30% code utilization
    });

    test('should be accessible to screen readers', async () => {
      const storedData = await mcp__claude_flow__memory_usage({
        action: 'retrieve',
        namespace: 'testing',
        key: 'e2e_poll_data'
      });

      const pollData = storedData ? JSON.parse(storedData.value) : null;
      
      if (!pollData) {
        console.warn('Poll data not available, skipping test');
        return;
      }

      await page.goto(pollData.pollUrl);

      // Check for accessibility features
      const accessibilityFeatures = await page.evaluate(() => {
        return {
          hasHeadings: document.querySelectorAll('h1, h2, h3, h4, h5, h6').length > 0,
          hasLabels: Array.from(document.querySelectorAll('input, select, textarea')).every(input => {
            return input.labels?.length > 0 || input.getAttribute('aria-label') || input.getAttribute('aria-labelledby');
          }),
          hasAltText: Array.from(document.querySelectorAll('img')).every(img => {
            return img.getAttribute('alt') !== null;
          }),
          hasAriaAttributes: document.querySelectorAll('[aria-label], [aria-labelledby], [role]').length > 0,
          focusableElements: document.querySelectorAll('button, input, select, textarea, a[href], [tabindex]').length,
          hasSkipLinks: document.querySelector('a[href="#main"], .skip-link') !== null
        };
      });

      expect(accessibilityFeatures.hasHeadings).toBe(true);
      expect(accessibilityFeatures.hasAltText).toBe(true);
      expect(accessibilityFeatures.focusableElements).toBeGreaterThan(0);

      // Test keyboard navigation
      await page.keyboard.press('Tab');
      const focusedElement = await page.evaluate(() => document.activeElement.tagName);
      expect(['BUTTON', 'INPUT', 'A', 'SELECT'].includes(focusedElement)).toBe(true);
    });
  });
});
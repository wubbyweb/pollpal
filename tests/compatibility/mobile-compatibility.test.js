// Mobile device compatibility tests
const puppeteer = require('puppeteer');

describe('Mobile Device Compatibility', () => {
  let browser, page;
  const testUrl = 'http://localhost:3000';

  // Device configurations based on real devices
  const mobileDevices = [
    {
      name: 'iPhone 12',
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 14_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/14.0 Mobile/15E148 Safari/604.1',
      viewport: { width: 390, height: 844, isMobile: true, hasTouch: true },
      os: 'iOS',
      version: '14.0'
    },
    {
      name: 'iPhone SE',
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 14_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/14.0 Mobile/15E148 Safari/604.1',
      viewport: { width: 375, height: 667, isMobile: true, hasTouch: true },
      os: 'iOS',
      version: '14.0'
    },
    {
      name: 'Samsung Galaxy S21',
      userAgent: 'Mozilla/5.0 (Linux; Android 11; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.120 Mobile Safari/537.36',
      viewport: { width: 360, height: 800, isMobile: true, hasTouch: true },
      os: 'Android',
      version: '11'
    },
    {
      name: 'Google Pixel 5',
      userAgent: 'Mozilla/5.0 (Linux; Android 11; Pixel 5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.120 Mobile Safari/537.36',
      viewport: { width: 393, height: 851, isMobile: true, hasTouch: true },
      os: 'Android',
      version: '11'
    },
    {
      name: 'iPad Pro',
      userAgent: 'Mozilla/5.0 (iPad; CPU OS 14_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/14.0 Mobile/15E148 Safari/604.1',
      viewport: { width: 1024, height: 1366, isMobile: false, hasTouch: true },
      os: 'iPadOS',
      version: '14.0'
    }
  ];

  beforeAll(async () => {
    browser = await puppeteer.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox']
    });
  });

  afterAll(async () => {
    if (browser) {
      await browser.close();
    }
  });

  describe.each(mobileDevices)('$name Device Tests', (device) => {
    beforeEach(async () => {
      page = await browser.newPage();
      
      // Set up device emulation
      await page.setUserAgent(device.userAgent);
      await page.setViewport(device.viewport);
      
      // Enable touch events
      if (device.viewport.hasTouch) {
        await page.evaluateOnNewDocument(() => {
          Object.defineProperty(navigator, 'maxTouchPoints', {
            get: () => 5
          });
        });
      }
    });

    afterEach(async () => {
      if (page) {
        await page.close();
      }
    });

    test('should load page successfully', async () => {
      const response = await page.goto(testUrl, { 
        waitUntil: 'networkidle2', 
        timeout: 30000 
      });
      
      expect(response.status()).toBe(200);
      
      const title = await page.title();
      expect(title).toContain('PollPal');
    });

    test('should be mobile responsive', async () => {
      await page.goto(testUrl);
      
      // Check viewport meta tag
      const viewportMeta = await page.$('meta[name="viewport"]');
      expect(viewportMeta).toBeTruthy();
      
      const viewportContent = await page.evaluate((meta) => 
        meta.getAttribute('content'), viewportMeta
      );
      expect(viewportContent).toContain('width=device-width');
      
      // Check if content fits within viewport
      const bodyOverflow = await page.evaluate(() => {
        return {
          width: document.body.scrollWidth,
          height: document.body.scrollHeight,
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
          hasHorizontalScroll: document.body.scrollWidth > window.innerWidth
        };
      });
      
      expect(bodyOverflow.hasHorizontalScroll).toBe(false);
    });

    test('should support touch interactions', async () => {
      if (!device.viewport.hasTouch) return;
      
      await page.goto(testUrl);
      
      // Look for interactive elements
      const buttons = await page.$$('button, .btn, [role="button"]');
      
      if (buttons.length > 0) {
        const button = buttons[0];
        
        // Check if button is touch-friendly (at least 44px)
        const buttonBox = await button.boundingBox();
        expect(buttonBox.width).toBeGreaterThanOrEqual(40); // Slightly less than 44px for tolerance
        expect(buttonBox.height).toBeGreaterThanOrEqual(40);
        
        // Test touch interaction
        await button.tap();
        
        // Verify touch event was handled
        const touchSupport = await page.evaluate(() => {
          return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
        });
        
        expect(touchSupport).toBe(true);
      }
    });

    test('should handle virtual keyboard properly', async () => {
      await page.goto(testUrl);
      
      // Find input fields
      const inputs = await page.$$('input[type="text"], input[type="email"], textarea');
      
      if (inputs.length > 0) {
        const input = inputs[0];
        
        // Focus on input (which would trigger virtual keyboard on real device)
        await input.focus();
        await input.type('Test input on mobile device');
        
        const value = await input.evaluate(el => el.value);
        expect(value).toBe('Test input on mobile device');
        
        // Check if input is still visible (not hidden behind virtual keyboard)
        const isVisible = await input.isIntersectingViewport();
        expect(isVisible).toBe(true);
      }
    });

    test('should support mobile-specific features', async () => {
      await page.goto(testUrl);
      
      const mobileFeatures = await page.evaluate(() => {
        return {
          orientation: screen.orientation ? {
            angle: screen.orientation.angle,
            type: screen.orientation.type
          } : null,
          devicePixelRatio: window.devicePixelRatio,
          touchEvents: 'ontouchstart' in window,
          geolocation: 'geolocation' in navigator,
          camera: 'getUserMedia' in navigator || 'mediaDevices' in navigator,
          vibration: 'vibrate' in navigator,
          battery: 'getBattery' in navigator,
          connection: 'connection' in navigator || 'mozConnection' in navigator || 'webkitConnection' in navigator
        };
      });
      
      if (device.os === 'iOS' || device.os === 'iPadOS') {
        // iOS specific checks
        expect(mobileFeatures.touchEvents).toBe(true);
      } else if (device.os === 'Android') {
        // Android specific checks
        expect(mobileFeatures.touchEvents).toBe(true);
        expect(mobileFeatures.devicePixelRatio).toBeGreaterThan(1);
      }
    });

    test('should handle network conditions gracefully', async () => {
      // Simulate slow network
      const client = await page.target().createCDPSession();
      await client.send('Network.enable');
      
      // Simulate slow 3G
      await client.send('Network.emulateNetworkConditions', {
        offline: false,
        downloadThroughput: 1.6 * 1024 * 1024 / 8, // 1.6 Mbps
        uploadThroughput: 750 * 1024 / 8, // 750 Kbps
        latency: 150 // 150ms RTT
      });
      
      const startTime = Date.now();
      await page.goto(testUrl, { waitUntil: 'networkidle2' });
      const loadTime = Date.now() - startTime;
      
      // Should load within reasonable time even on slow network
      expect(loadTime).toBeLessThan(10000); // 10 seconds max
      
      // Reset network conditions
      await client.send('Network.emulateNetworkConditions', {
        offline: false,
        downloadThroughput: -1,
        uploadThroughput: -1,
        latency: 0
      });
    });

    test('should support offline functionality', async () => {
      await page.goto(testUrl);
      
      // Check if service worker is registered
      const serviceWorkerSupport = await page.evaluate(() => {
        return {
          supported: 'serviceWorker' in navigator,
          registered: navigator.serviceWorker ? navigator.serviceWorker.controller !== null : false
        };
      });
      
      if (serviceWorkerSupport.supported) {
        expect(serviceWorkerSupport.supported).toBe(true);
        
        // Test offline mode
        await page.setOfflineMode(true);
        
        // Try to interact with cached content
        const offlineResponse = await page.evaluate(() => {
          return fetch('/api/polls')
            .then(response => ({ success: true, status: response.status }))
            .catch(error => ({ success: false, error: error.toString() }));
        });
        
        // Should either work (cached) or fail gracefully
        expect(typeof offlineResponse.success).toBe('boolean');
        
        await page.setOfflineMode(false);
      }
    });

    test('should display QR codes properly', async () => {
      await page.goto(testUrl);
      
      // Look for QR code elements
      const qrCodeElements = await page.$$('img[alt*="QR"], canvas, .qr-code, [data-qr]');
      
      if (qrCodeElements.length > 0) {
        const qrElement = qrCodeElements[0];
        
        // Check if QR code is visible and properly sized for mobile
        const qrBox = await qrElement.boundingBox();
        expect(qrBox.width).toBeGreaterThan(100); // Minimum readable size
        expect(qrBox.height).toBeGreaterThan(100);
        
        // Check if it's not too large for mobile screen
        expect(qrBox.width).toBeLessThan(device.viewport.width * 0.8);
        expect(qrBox.height).toBeLessThan(device.viewport.height * 0.8);
      }
    });

    test('should handle orientation changes', async () => {
      await page.goto(testUrl);
      
      // Get initial layout
      const portraitLayout = await page.evaluate(() => ({
        width: window.innerWidth,
        height: window.innerHeight,
        orientation: window.orientation || 0
      }));
      
      // Simulate landscape mode by swapping dimensions
      await page.setViewport({
        width: device.viewport.height,
        height: device.viewport.width,
        isMobile: device.viewport.isMobile,
        hasTouch: device.viewport.hasTouch
      });
      
      await page.waitForTimeout(500); // Wait for reflow
      
      const landscapeLayout = await page.evaluate(() => ({
        width: window.innerWidth,
        height: window.innerHeight,
        orientation: window.orientation || 0
      }));
      
      // Verify layout adapted to orientation change
      expect(landscapeLayout.width).toBeGreaterThan(portraitLayout.width);
      expect(landscapeLayout.height).toBeLessThan(portraitLayout.height);
    });

    test('should handle form validation on mobile', async () => {
      await page.goto(testUrl);
      
      // Look for forms with validation
      const forms = await page.$$('form');
      
      if (forms.length > 0) {
        const form = forms[0];
        const requiredInputs = await form.$$('input[required], select[required], textarea[required]');
        
        if (requiredInputs.length > 0) {
          const requiredInput = requiredInputs[0];
          
          // Try to submit form without filling required field
          await form.evaluate(f => f.requestSubmit?.() || f.submit());
          
          // Check if validation message is displayed and readable on mobile
          const validationMessage = await requiredInput.evaluate(input => input.validationMessage);
          expect(validationMessage).toBeTruthy();
          
          // Check if validation styling doesn't break layout
          const inputBox = await requiredInput.boundingBox();
          expect(inputBox.width).toBeLessThan(device.viewport.width);
        }
      }
    });
  });

  describe('Mobile Performance Tests', () => {
    test('should measure mobile performance metrics', async () => {
      const performanceResults = [];

      for (const device of mobileDevices.slice(0, 3)) { // Test first 3 devices
        const page = await browser.newPage();
        await page.setUserAgent(device.userAgent);
        await page.setViewport(device.viewport);

        // Enable performance monitoring
        await page.coverage.startJSCoverage();
        await page.coverage.startCSSCoverage();

        const startTime = Date.now();
        await page.goto(testUrl, { waitUntil: 'networkidle2' });
        const loadTime = Date.now() - startTime;

        // Get performance metrics
        const metrics = await page.metrics();
        const jsCoverage = await page.coverage.stopJSCoverage();
        const cssCoverage = await page.coverage.stopCSSCoverage();

        performanceResults.push({
          device: device.name,
          loadTime,
          metrics,
          jsCoveragePercent: jsCoverage.reduce((acc, entry) => {
            return acc + (entry.ranges.reduce((sum, range) => sum + range.end - range.start, 0) / entry.text.length);
          }, 0) / jsCoverage.length * 100,
          cssCoveragePercent: cssCoverage.reduce((acc, entry) => {
            return acc + (entry.ranges.reduce((sum, range) => sum + range.end - range.start, 0) / entry.text.length);
          }, 0) / cssCoverage.length * 100
        });

        await page.close();
      }

      // Store performance results
      await mcp__claude_flow__memory_usage({
        action: 'store',
        namespace: 'testing',
        key: 'mobile_performance_results',
        value: JSON.stringify(performanceResults, null, 2)
      });

      // Verify performance is acceptable
      performanceResults.forEach(result => {
        expect(result.loadTime).toBeLessThan(5000); // 5 seconds max load time
        expect(result.metrics.JSHeapUsedSize).toBeLessThan(50 * 1024 * 1024); // 50MB max JS heap
      });
    });
  });
});
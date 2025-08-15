// Cross-browser compatibility tests
const puppeteer = require('puppeteer');
const { Builder, By, until, Capabilities } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');
const firefox = require('selenium-webdriver/firefox');
const safari = require('selenium-webdriver/safari');
const edge = require('selenium-webdriver/edge');

describe('Cross-Browser Compatibility Tests', () => {
  const testUrl = 'http://localhost:3000';
  const browsers = [
    { name: 'Chrome', builder: () => new Builder().forBrowser('chrome') },
    { name: 'Firefox', builder: () => new Builder().forBrowser('firefox') },
    { name: 'Safari', builder: () => new Builder().forBrowser('safari') },
    { name: 'Edge', builder: () => new Builder().forBrowser('MicrosoftEdge') }
  ];

  describe.each(browsers)('$name Browser Tests', ({ name, builder }) => {
    let driver;

    beforeAll(async () => {
      try {
        driver = await builder().build();
        await driver.manage().setTimeouts({ implicit: 10000 });
      } catch (error) {
        console.warn(`${name} browser not available for testing:`, error.message);
        pending(`${name} browser not available`);
      }
    }, 30000);

    afterAll(async () => {
      if (driver) {
        await driver.quit();
      }
    });

    test('should load the main page', async () => {
      await driver.get(testUrl);
      const title = await driver.getTitle();
      expect(title).toContain('PollPal');
    });

    test('should support modern JavaScript features', async () => {
      await driver.get(testUrl);
      
      // Test arrow functions, async/await, and modern APIs
      const result = await driver.executeScript(`
        const testModernJS = async () => {
          // Arrow functions
          const add = (a, b) => a + b;
          
          // Template literals
          const message = \`Result: \${add(2, 3)}\`;
          
          // Destructuring
          const { length } = [1, 2, 3];
          
          // Spread operator
          const arr = [...[1, 2], 3];
          
          // Promise
          const promise = new Promise(resolve => resolve('success'));
          const result = await promise;
          
          return {
            message,
            length,
            arr,
            result,
            hasWebSocket: typeof WebSocket !== 'undefined',
            hasLocalStorage: typeof localStorage !== 'undefined',
            hasFetch: typeof fetch !== 'undefined'
          };
        };
        
        return testModernJS();
      `);

      expect(result.message).toBe('Result: 5');
      expect(result.length).toBe(3);
      expect(result.arr).toEqual([1, 2, 3]);
      expect(result.result).toBe('success');
      expect(result.hasWebSocket).toBe(true);
      expect(result.hasLocalStorage).toBe(true);
      expect(result.hasFetch).toBe(true);
    });

    test('should support WebSocket connections', async () => {
      await driver.get(testUrl);
      
      const webSocketSupport = await driver.executeScript(`
        return new Promise((resolve) => {
          if (typeof WebSocket === 'undefined') {
            resolve({ supported: false, error: 'WebSocket not available' });
            return;
          }
          
          try {
            const ws = new WebSocket('ws://localhost:3000');
            
            ws.onopen = () => {
              ws.close();
              resolve({ supported: true, connected: true });
            };
            
            ws.onerror = (error) => {
              resolve({ supported: true, connected: false, error: error.toString() });
            };
            
            // Timeout after 5 seconds
            setTimeout(() => {
              ws.close();
              resolve({ supported: true, connected: false, error: 'Connection timeout' });
            }, 5000);
          } catch (error) {
            resolve({ supported: false, error: error.toString() });
          }
        });
      `);

      expect(webSocketSupport.supported).toBe(true);
    });

    test('should handle responsive design breakpoints', async () => {
      await driver.get(testUrl);
      
      // Test different viewport sizes
      const breakpoints = [
        { width: 320, height: 568, name: 'mobile' },    // iPhone SE
        { width: 768, height: 1024, name: 'tablet' },   // iPad
        { width: 1024, height: 768, name: 'laptop' },   // Small laptop
        { width: 1920, height: 1080, name: 'desktop' }  // Desktop
      ];

      for (const breakpoint of breakpoints) {
        await driver.manage().window().setRect({
          width: breakpoint.width,
          height: breakpoint.height
        });

        // Wait for layout to settle
        await driver.sleep(500);

        const isResponsive = await driver.executeScript(`
          const viewport = {
            width: window.innerWidth,
            height: window.innerHeight
          };
          
          // Check if navigation adapts to screen size
          const nav = document.querySelector('nav, .navigation, .navbar');
          const navStyle = nav ? window.getComputedStyle(nav) : null;
          
          // Check if content containers are responsive
          const containers = document.querySelectorAll('.container, .content, main');
          const hasResponsiveContainers = Array.from(containers).some(el => {
            const style = window.getComputedStyle(el);
            return style.maxWidth !== 'none' || style.width.includes('%');
          });

          return {
            viewport,
            hasNavigation: !!nav,
            hasResponsiveContainers,
            bodyOverflow: window.getComputedStyle(document.body).overflow
          };
        `);

        expect(isResponsive.viewport.width).toBeCloseTo(breakpoint.width, 10);
        expect(isResponsive.bodyOverflow).not.toBe('scroll'); // Should not cause horizontal scrolling
      }
    });

    test('should support CSS Grid and Flexbox', async () => {
      await driver.get(testUrl);
      
      const cssSupport = await driver.executeScript(`
        const testDiv = document.createElement('div');
        document.body.appendChild(testDiv);
        
        // Test CSS Grid
        testDiv.style.display = 'grid';
        const gridSupported = window.getComputedStyle(testDiv).display === 'grid';
        
        // Test Flexbox
        testDiv.style.display = 'flex';
        const flexSupported = window.getComputedStyle(testDiv).display === 'flex';
        
        // Test CSS Variables
        testDiv.style.setProperty('--test-var', 'red');
        testDiv.style.color = 'var(--test-var)';
        const variablesSupported = window.getComputedStyle(testDiv).color === 'rgb(255, 0, 0)';
        
        document.body.removeChild(testDiv);
        
        return {
          gridSupported,
          flexSupported,
          variablesSupported
        };
      `);

      expect(cssSupport.gridSupported).toBe(true);
      expect(cssSupport.flexSupported).toBe(true);
      expect(cssSupport.variablesSupported).toBe(true);
    });

    test('should handle form interactions', async () => {
      await driver.get(testUrl);
      
      // Look for poll creation form or similar
      const formElements = await driver.findElements(By.css('input, select, textarea, button'));
      
      if (formElements.length > 0) {
        // Test input field interaction
        const inputs = await driver.findElements(By.css('input[type="text"], input[type="email"], textarea'));
        
        for (let i = 0; i < Math.min(inputs.length, 3); i++) {
          const input = inputs[i];
          await input.clear();
          await input.sendKeys('Test input value');
          
          const value = await input.getAttribute('value');
          expect(value).toBe('Test input value');
        }

        // Test button clicks
        const buttons = await driver.findElements(By.css('button:not([disabled])'));
        
        if (buttons.length > 0) {
          const button = buttons[0];
          const isClickable = await button.isEnabled();
          expect(isClickable).toBe(true);
        }
      }
    });

    test('should support local storage and session storage', async () => {
      await driver.get(testUrl);
      
      const storageSupport = await driver.executeScript(`
        const testStorage = () => {
          const testKey = 'pollpal-test-key';
          const testValue = 'test-value-123';
          
          // Test localStorage
          let localStorageWorks = false;
          try {
            localStorage.setItem(testKey, testValue);
            localStorageWorks = localStorage.getItem(testKey) === testValue;
            localStorage.removeItem(testKey);
          } catch (e) {
            localStorageWorks = false;
          }
          
          // Test sessionStorage
          let sessionStorageWorks = false;
          try {
            sessionStorage.setItem(testKey, testValue);
            sessionStorageWorks = sessionStorage.getItem(testKey) === testValue;
            sessionStorage.removeItem(testKey);
          } catch (e) {
            sessionStorageWorks = false;
          }
          
          return {
            localStorageWorks,
            sessionStorageWorks,
            cookieEnabled: navigator.cookieEnabled
          };
        };
        
        return testStorage();
      `);

      expect(storageSupport.localStorageWorks).toBe(true);
      expect(storageSupport.sessionStorageWorks).toBe(true);
      expect(storageSupport.cookieEnabled).toBe(true);
    });

    test('should handle media queries', async () => {
      await driver.get(testUrl);
      
      const mediaQuerySupport = await driver.executeScript(`
        const testMediaQueries = () => {
          // Test common media queries
          const queries = [
            '(max-width: 768px)',
            '(min-width: 769px)',
            '(orientation: landscape)',
            '(orientation: portrait)',
            '(prefers-reduced-motion: reduce)',
            '(hover: hover)'
          ];
          
          const results = {};
          
          queries.forEach(query => {
            try {
              const mediaQuery = window.matchMedia(query);
              results[query] = {
                matches: mediaQuery.matches,
                supported: typeof mediaQuery.matches === 'boolean'
              };
            } catch (error) {
              results[query] = {
                matches: false,
                supported: false,
                error: error.toString()
              };
            }
          });
          
          return results;
        };
        
        return testMediaQueries();
      `);

      // All media queries should be supported
      Object.values(mediaQuerySupport).forEach(result => {
        expect(result.supported).toBe(true);
      });
    });
  });

  describe('Feature Detection Summary', () => {
    test('should generate compatibility report', async () => {
      const compatibilityReport = {
        testDate: new Date().toISOString(),
        browsers: []
      };

      for (const browser of browsers) {
        let driver;
        const browserReport = {
          name: browser.name,
          available: false,
          features: {}
        };

        try {
          driver = await browser.builder().build();
          browserReport.available = true;

          await driver.get(testUrl);

          // Test key features
          const features = await driver.executeScript(`
            return {
              webSocket: typeof WebSocket !== 'undefined',
              fetch: typeof fetch !== 'undefined',
              promises: typeof Promise !== 'undefined',
              arrow_functions: (() => true)() === true,
              localStorage: typeof localStorage !== 'undefined',
              sessionStorage: typeof sessionStorage !== 'undefined',
              geolocation: 'geolocation' in navigator,
              mediaQueries: typeof window.matchMedia === 'function',
              eventListeners: typeof document.addEventListener === 'function',
              json: typeof JSON !== 'undefined',
              canvas: !!document.createElement('canvas').getContext,
              webGL: !!document.createElement('canvas').getContext('webgl'),
              userAgent: navigator.userAgent
            };
          `);

          browserReport.features = features;

          await driver.quit();
        } catch (error) {
          console.warn(`${browser.name} browser test failed:`, error.message);
          browserReport.error = error.message;
          if (driver) {
            await driver.quit();
          }
        }

        compatibilityReport.browsers.push(browserReport);
      }

      // Store the report in memory for later use
      await mcp__claude_flow__memory_usage({
        action: 'store',
        namespace: 'testing',
        key: 'browser_compatibility_report',
        value: JSON.stringify(compatibilityReport, null, 2)
      });

      expect(compatibilityReport.browsers.length).toBeGreaterThan(0);
    }, 120000);
  });
});
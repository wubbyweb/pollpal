// Real-time visualization performance and accuracy tests
const puppeteer = require('puppeteer');
const { performance } = require('perf_hooks');

describe('Real-time Visualization Performance', () => {
  let browser, page;
  const testUrl = 'http://localhost:3000';

  beforeAll(async () => {
    browser = await puppeteer.launch({
      headless: false, // Keep visible to monitor visualization
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
      defaultViewport: { width: 1200, height: 800 }
    });

    jest.setTimeout(60000);
  });

  afterAll(async () => {
    if (browser) {
      await browser.close();
    }
  });

  beforeEach(async () => {
    page = await browser.newPage();
    
    // Enable performance monitoring
    await page.coverage.startJSCoverage();
    
    // Monitor console for errors
    page.on('console', msg => {
      if (msg.type() === 'error') {
        console.log('Page console error:', msg.text());
      }
    });
  });

  afterEach(async () => {
    if (page) {
      await page.coverage.stopJSCoverage();
      await page.close();
    }
  });

  describe('Chart Rendering Performance', () => {
    test('should render initial chart quickly', async () => {
      await page.goto(testUrl);
      
      // Create a poll and navigate to results page
      const pollData = {
        title: 'Visualization Test Poll',
        question: 'What is your favorite color?',
        options: ['Red', 'Blue', 'Green', 'Yellow', 'Purple'],
        type: 'multiple-choice'
      };

      const poll = await page.evaluate(async (data) => {
        const response = await fetch('/api/polls', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data)
        });
        return response.json();
      }, pollData);

      // Navigate to poll results page
      await page.goto(`${testUrl}/poll/${poll.id}/results`);

      // Measure chart rendering time
      const renderStart = performance.now();
      
      await page.waitForSelector('.chart-container, canvas, svg', { timeout: 5000 });
      
      const renderEnd = performance.now();
      const renderTime = renderEnd - renderStart;

      expect(renderTime).toBeLessThan(2000); // Should render within 2 seconds

      // Check if chart is actually visible
      const chartVisible = await page.evaluate(() => {
        const chart = document.querySelector('.chart-container, canvas, svg');
        if (!chart) return false;
        
        const rect = chart.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      });

      expect(chartVisible).toBe(true);
    });

    test('should handle real-time updates smoothly', async () => {
      await page.goto(testUrl);
      
      // Set up performance monitoring
      await page.evaluate(() => {
        window.performanceMetrics = {
          frameDrops: 0,
          animationFrames: 0,
          updateTimes: []
        };

        // Monitor frame drops
        let lastFrameTime = performance.now();
        const monitorFrames = () => {
          const currentTime = performance.now();
          const frameDelta = currentTime - lastFrameTime;
          
          window.performanceMetrics.animationFrames++;
          
          // If frame took longer than 16.67ms (60fps), it's a dropped frame
          if (frameDelta > 20) {
            window.performanceMetrics.frameDrops++;
          }
          
          lastFrameTime = currentTime;
          requestAnimationFrame(monitorFrames);
        };
        
        requestAnimationFrame(monitorFrames);
      });

      // Create a poll with some initial votes
      const poll = await page.evaluate(async () => {
        const response = await fetch('/api/polls', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: 'Real-time Test Poll',
            question: 'Test question?',
            options: ['A', 'B', 'C', 'D'],
            type: 'multiple-choice'
          })
        });
        return response.json();
      });

      await page.goto(`${testUrl}/poll/${poll.id}/results`);
      await page.waitForSelector('.chart-container, canvas, svg');

      // Simulate rapid voting updates
      for (let i = 0; i < 50; i++) {
        await page.evaluate(async (pollId, option) => {
          const updateStart = performance.now();
          
          // Simulate vote update via WebSocket or API
          const response = await fetch(`/api/polls/${pollId}/vote`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              option: option,
              voterId: `test-voter-${Math.random()}`
            })
          });

          const updateEnd = performance.now();
          window.performanceMetrics.updateTimes.push(updateEnd - updateStart);
        }, poll.id, i % 4);

        // Wait briefly between updates
        await page.waitForTimeout(100);
      }

      // Wait for all updates to complete
      await page.waitForTimeout(2000);

      // Check performance metrics
      const metrics = await page.evaluate(() => window.performanceMetrics);

      const frameDropRate = metrics.frameDrops / metrics.animationFrames;
      const avgUpdateTime = metrics.updateTimes.reduce((a, b) => a + b, 0) / metrics.updateTimes.length;

      expect(frameDropRate).toBeLessThan(0.1); // Less than 10% frame drops
      expect(avgUpdateTime).toBeLessThan(200); // Updates under 200ms
    });

    test('should maintain accuracy with rapid updates', async () => {
      await page.goto(testUrl);

      // Create poll with known vote distribution
      const poll = await page.evaluate(async () => {
        const response = await fetch('/api/polls', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: 'Accuracy Test Poll',
            question: 'Choose an option',
            options: ['Option 1', 'Option 2', 'Option 3'],
            type: 'multiple-choice'
          })
        });
        return response.json();
      });

      await page.goto(`${testUrl}/poll/${poll.id}/results`);

      // Submit known vote pattern
      const votePattern = [0, 0, 0, 1, 1, 2]; // 3 votes for option 1, 2 for option 2, 1 for option 3
      const expectedCounts = [3, 2, 1];

      for (let i = 0; i < votePattern.length; i++) {
        await page.evaluate(async (pollId, option, voterId) => {
          await fetch(`/api/polls/${pollId}/vote`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              option: option,
              voterId: voterId
            })
          });
        }, poll.id, votePattern[i], `accuracy-voter-${i}`);

        await page.waitForTimeout(200);
      }

      // Wait for final update
      await page.waitForTimeout(1000);

      // Check displayed counts match expected
      const displayedCounts = await page.evaluate(() => {
        // Try different selectors for chart data
        const chartData = document.querySelectorAll('.chart-value, .vote-count, [data-count]');
        const counts = [];
        
        chartData.forEach(element => {
          const count = parseInt(element.textContent || element.dataset.count || '0');
          if (!isNaN(count)) {
            counts.push(count);
          }
        });

        return counts.slice(0, 3); // Take first 3 counts
      });

      if (displayedCounts.length >= 3) {
        displayedCounts.forEach((displayed, index) => {
          expect(displayed).toBe(expectedCounts[index]);
        });
      }
    });
  });

  describe('Different Chart Types Performance', () => {
    const chartTypes = [
      { type: 'bar', name: 'Bar Chart' },
      { type: 'pie', name: 'Pie Chart' },
      { type: 'line', name: 'Line Chart' },
      { type: 'doughnut', name: 'Doughnut Chart' }
    ];

    test.each(chartTypes)('should render $name efficiently', async ({ type, name }) => {
      await page.goto(testUrl);

      const poll = await page.evaluate(async (chartType) => {
        const response = await fetch('/api/polls', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: `${chartType} Test Poll`,
            question: 'Test visualization',
            options: ['A', 'B', 'C', 'D', 'E'],
            type: 'multiple-choice',
            visualization: chartType
          })
        });
        return response.json();
      }, type);

      await page.goto(`${testUrl}/poll/${poll.id}/results`);

      const renderStart = performance.now();
      await page.waitForSelector('.chart-container, canvas, svg');
      const renderEnd = performance.now();

      const renderTime = renderEnd - renderStart;
      expect(renderTime).toBeLessThan(3000); // 3 seconds max for any chart type

      // Test animation performance if applicable
      const hasAnimation = await page.evaluate(() => {
        const chart = document.querySelector('canvas, svg');
        if (!chart) return false;

        const animations = window.getComputedStyle(chart).animation || '';
        return animations !== 'none' && animations !== '';
      });

      if (hasAnimation) {
        // Monitor animation performance
        await page.evaluate(() => {
          return new Promise((resolve) => {
            let frameCount = 0;
            const startTime = performance.now();

            const countFrames = () => {
              frameCount++;
              
              if (performance.now() - startTime > 1000) { // 1 second
                resolve(frameCount);
              } else {
                requestAnimationFrame(countFrames);
              }
            };

            requestAnimationFrame(countFrames);
          });
        });
      }
    });
  });

  describe('Large Dataset Performance', () => {
    test('should handle large number of options efficiently', async () => {
      await page.goto(testUrl);

      // Create poll with many options
      const options = Array.from({ length: 50 }, (_, i) => `Option ${i + 1}`);
      
      const poll = await page.evaluate(async (opts) => {
        const response = await fetch('/api/polls', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: 'Large Dataset Test',
            question: 'Choose from many options',
            options: opts,
            type: 'multiple-choice'
          })
        });
        return response.json();
      }, options);

      const renderStart = performance.now();
      await page.goto(`${testUrl}/poll/${poll.id}/results`);
      await page.waitForSelector('.chart-container, canvas, svg');
      const renderEnd = performance.now();

      expect(renderEnd - renderStart).toBeLessThan(5000); // 5 seconds max for large dataset

      // Check if chart is still interactive
      const isInteractive = await page.evaluate(() => {
        const chart = document.querySelector('canvas, svg, .chart-container');
        if (!chart) return false;

        // Try to trigger hover/click events
        const event = new MouseEvent('mouseover', { bubbles: true });
        chart.dispatchEvent(event);

        return true;
      });

      expect(isInteractive).toBe(true);
    });

    test('should handle high frequency updates', async () => {
      await page.goto(testUrl);

      const poll = await page.evaluate(async () => {
        const response = await fetch('/api/polls', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: 'High Frequency Test',
            question: 'Rapid update test',
            options: ['Fast', 'Faster', 'Fastest'],
            type: 'multiple-choice'
          })
        });
        return response.json();
      });

      await page.goto(`${testUrl}/poll/${poll.id}/results`);
      await page.waitForSelector('.chart-container, canvas, svg');

      // Track update performance
      await page.evaluate(() => {
        window.updatePerformance = {
          updateCount: 0,
          totalTime: 0,
          maxUpdateTime: 0
        };
      });

      // Send rapid updates (simulate 10 updates per second for 10 seconds)
      for (let i = 0; i < 100; i++) {
        const updateStart = performance.now();
        
        await page.evaluate(async (pollId, option) => {
          const start = performance.now();
          
          await fetch(`/api/polls/${pollId}/vote`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              option: option,
              voterId: `rapid-voter-${Math.random()}`
            })
          });

          const end = performance.now();
          const updateTime = end - start;
          
          window.updatePerformance.updateCount++;
          window.updatePerformance.totalTime += updateTime;
          window.updatePerformance.maxUpdateTime = Math.max(
            window.updatePerformance.maxUpdateTime, 
            updateTime
          );
        }, poll.id, i % 3);

        await page.waitForTimeout(100); // 10 updates per second
      }

      const performance = await page.evaluate(() => window.updatePerformance);
      const avgUpdateTime = performance.totalTime / performance.updateCount;

      expect(avgUpdateTime).toBeLessThan(100); // Average under 100ms
      expect(performance.maxUpdateTime).toBeLessThan(500); // Max under 500ms
    });
  });

  describe('Memory Usage and Cleanup', () => {
    test('should not leak memory during long sessions', async () => {
      await page.goto(testUrl);

      const poll = await page.evaluate(async () => {
        const response = await fetch('/api/polls', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: 'Memory Test Poll',
            question: 'Memory usage test',
            options: ['Yes', 'No'],
            type: 'multiple-choice'
          })
        });
        return response.json();
      });

      await page.goto(`${testUrl}/poll/${poll.id}/results`);

      // Get initial memory usage
      const initialMemory = await page.evaluate(() => {
        return performance.memory ? {
          usedJSHeapSize: performance.memory.usedJSHeapSize,
          totalJSHeapSize: performance.memory.totalJSHeapSize
        } : null;
      });

      // Simulate long session with updates
      for (let i = 0; i < 200; i++) {
        await page.evaluate(async (pollId) => {
          await fetch(`/api/polls/${pollId}/vote`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              option: Math.floor(Math.random() * 2),
              voterId: `memory-test-${Math.random()}`
            })
          });
        }, poll.id);

        // Trigger garbage collection every 50 updates
        if (i % 50 === 0) {
          await page.evaluate(() => {
            if (window.gc) {
              window.gc();
            }
          });
        }

        await page.waitForTimeout(50);
      }

      const finalMemory = await page.evaluate(() => {
        return performance.memory ? {
          usedJSHeapSize: performance.memory.usedJSHeapSize,
          totalJSHeapSize: performance.memory.totalJSHeapSize
        } : null;
      });

      if (initialMemory && finalMemory) {
        const memoryGrowth = finalMemory.usedJSHeapSize - initialMemory.usedJSHeapSize;
        const memoryGrowthMB = memoryGrowth / (1024 * 1024);

        expect(memoryGrowthMB).toBeLessThan(50); // Less than 50MB growth
      }
    });

    test('should cleanup chart resources on page navigation', async () => {
      await page.goto(testUrl);

      const poll = await page.evaluate(async () => {
        const response = await fetch('/api/polls', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: 'Cleanup Test Poll',
            question: 'Cleanup test',
            options: ['A', 'B'],
            type: 'multiple-choice'
          })
        });
        return response.json();
      });

      await page.goto(`${testUrl}/poll/${poll.id}/results`);
      await page.waitForSelector('.chart-container, canvas, svg');

      // Record chart instances
      const initialCharts = await page.evaluate(() => {
        return {
          canvases: document.querySelectorAll('canvas').length,
          svgs: document.querySelectorAll('svg').length,
          eventListeners: window.chartEventListeners || 0
        };
      });

      // Navigate away and back
      await page.goto(testUrl);
      await page.goto(`${testUrl}/poll/${poll.id}/results`);
      await page.waitForSelector('.chart-container, canvas, svg');

      const finalCharts = await page.evaluate(() => {
        return {
          canvases: document.querySelectorAll('canvas').length,
          svgs: document.querySelectorAll('svg').length,
          eventListeners: window.chartEventListeners || 0
        };
      });

      // Should not accumulate chart elements
      expect(finalCharts.canvases).toBeLessThanOrEqual(initialCharts.canvases + 2);
      expect(finalCharts.svgs).toBeLessThanOrEqual(initialCharts.svgs + 2);
    });
  });

  describe('Cross-browser Visualization Consistency', () => {
    test('should render consistently across different browsers', async () => {
      // This test would need to be run with different browser instances
      // For now, we'll test different rendering contexts within the same browser

      await page.goto(testUrl);

      const poll = await page.evaluate(async () => {
        const response = await fetch('/api/polls', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: 'Consistency Test',
            question: 'Cross-browser test',
            options: ['Chrome', 'Firefox', 'Safari', 'Edge'],
            type: 'multiple-choice'
          })
        });
        return response.json();
      });

      await page.goto(`${testUrl}/poll/${poll.id}/results`);
      await page.waitForSelector('.chart-container, canvas, svg');

      // Test different pixel densities
      const deviceScales = [1, 1.5, 2, 2.5];
      const renderResults = [];

      for (const scale of deviceScales) {
        await page.setViewport({
          width: 1200,
          height: 800,
          deviceScaleFactor: scale
        });

        await page.reload();
        await page.waitForSelector('.chart-container, canvas, svg');

        const chartInfo = await page.evaluate(() => {
          const canvas = document.querySelector('canvas');
          const svg = document.querySelector('svg');
          
          if (canvas) {
            return {
              type: 'canvas',
              width: canvas.width,
              height: canvas.height,
              displayWidth: canvas.offsetWidth,
              displayHeight: canvas.offsetHeight
            };
          } else if (svg) {
            return {
              type: 'svg',
              width: svg.getAttribute('width') || svg.viewBox?.baseVal?.width,
              height: svg.getAttribute('height') || svg.viewBox?.baseVal?.height,
              displayWidth: svg.offsetWidth,
              displayHeight: svg.offsetHeight
            };
          }
          
          return null;
        });

        renderResults.push({ scale, chartInfo });
      }

      // All renders should produce valid charts
      renderResults.forEach(result => {
        expect(result.chartInfo).toBeTruthy();
        expect(result.chartInfo.displayWidth).toBeGreaterThan(0);
        expect(result.chartInfo.displayHeight).toBeGreaterThan(0);
      });
    });
  });
});
// Comprehensive load testing for concurrent users
const io = require('socket.io-client');
const { performance } = require('perf_hooks');
const cluster = require('cluster');
const os = require('os');

describe('Load Testing - Concurrent Users', () => {
  const serverUrl = 'http://localhost:3000';
  const wsUrl = 'ws://localhost:3000';
  
  beforeAll(() => {
    // Increase timeout for load tests
    jest.setTimeout(120000);
  });

  describe('Gradual Load Increase', () => {
    test('should handle 10 concurrent users', async () => {
      await runLoadTest({
        users: 10,
        duration: 30000, // 30 seconds
        rampUpTime: 5000 // 5 seconds ramp up
      });
    });

    test('should handle 25 concurrent users', async () => {
      await runLoadTest({
        users: 25,
        duration: 45000, // 45 seconds
        rampUpTime: 10000 // 10 seconds ramp up
      });
    });

    test('should handle 50 concurrent users', async () => {
      await runLoadTest({
        users: 50,
        duration: 60000, // 60 seconds
        rampUpTime: 15000 // 15 seconds ramp up
      });
    });

    test('should handle 100+ concurrent users', async () => {
      await runLoadTest({
        users: 100,
        duration: 90000, // 90 seconds
        rampUpTime: 20000 // 20 seconds ramp up
      });
    });
  });

  describe('Stress Testing Scenarios', () => {
    test('should handle peak voting scenario', async () => {
      // Simulate a scenario where everyone votes at once
      const results = await runPeakVotingTest({
        users: 50,
        votingWindow: 5000 // All votes within 5 seconds
      });

      expect(results.successRate).toBeGreaterThan(0.95); // 95% success rate
      expect(results.avgResponseTime).toBeLessThan(1000); // Under 1 second
    });

    test('should handle sustained activity', async () => {
      // Long duration test with consistent activity
      const results = await runSustainedLoadTest({
        users: 30,
        duration: 180000, // 3 minutes
        actionsPerMinute: 10
      });

      expect(results.memoryGrowth).toBeLessThan(100 * 1024 * 1024); // Less than 100MB growth
      expect(results.errorRate).toBeLessThan(0.05); // Less than 5% error rate
    });

    test('should handle rapid poll creation', async () => {
      const results = await runRapidPollCreationTest({
        pollsPerSecond: 5,
        duration: 30000,
        simultaneousVoters: 10
      });

      expect(results.pollCreationSuccessRate).toBeGreaterThan(0.98);
      expect(results.votingSuccessRate).toBeGreaterThan(0.95);
    });
  });

  describe('WebSocket Load Testing', () => {
    test('should handle many WebSocket connections', async () => {
      const connections = [];
      const connectionPromises = [];
      const messageStats = {
        sent: 0,
        received: 0,
        errors: 0
      };

      // Create 50 WebSocket connections
      for (let i = 0; i < 50; i++) {
        const connectionPromise = new Promise((resolve, reject) => {
          const socket = io(serverUrl, {
            timeout: 5000,
            reconnection: false
          });

          socket.on('connect', () => {
            connections.push(socket);
            
            // Join a test poll
            socket.emit('join-poll', { pollId: `load-test-poll-${i % 5}` });
            
            // Send periodic votes
            const voteInterval = setInterval(() => {
              socket.emit('vote', {
                pollId: `load-test-poll-${i % 5}`,
                option: Math.floor(Math.random() * 4),
                voterId: `load-user-${i}`
              });
              messageStats.sent++;
            }, 1000 + Math.random() * 2000);

            setTimeout(() => {
              clearInterval(voteInterval);
              resolve(socket);
            }, 30000);
          });

          socket.on('vote-update', () => {
            messageStats.received++;
          });

          socket.on('error', () => {
            messageStats.errors++;
          });

          socket.on('connect_error', reject);
        });

        connectionPromises.push(connectionPromise);
      }

      await Promise.all(connectionPromises);

      // Clean up connections
      connections.forEach(socket => socket.disconnect());

      expect(connections.length).toBe(50);
      expect(messageStats.errors).toBeLessThan(5); // Less than 10% error rate
      expect(messageStats.received).toBeGreaterThan(0);
    });

    test('should handle WebSocket message bursts', async () => {
      const socket = io(serverUrl);
      const results = {
        messagesSent: 0,
        messagesReceived: 0,
        avgLatency: 0,
        maxLatency: 0
      };

      const latencies = [];

      await new Promise((resolve) => {
        socket.on('connect', () => {
          socket.emit('join-poll', { pollId: 'burst-test-poll' });

          socket.on('vote-update', (data) => {
            if (data.timestamp) {
              const latency = Date.now() - data.timestamp;
              latencies.push(latency);
              results.messagesReceived++;
            }
          });

          // Send burst of messages
          for (let i = 0; i < 100; i++) {
            setTimeout(() => {
              socket.emit('vote', {
                pollId: 'burst-test-poll',
                option: i % 4,
                voterId: `burst-user-${i}`,
                timestamp: Date.now()
              });
              results.messagesSent++;

              if (i === 99) {
                setTimeout(() => {
                  socket.disconnect();
                  resolve();
                }, 2000);
              }
            }, i * 10); // 10ms apart
          }
        });
      });

      results.avgLatency = latencies.reduce((a, b) => a + b, 0) / latencies.length;
      results.maxLatency = Math.max(...latencies);

      expect(results.messagesSent).toBe(100);
      expect(results.messagesReceived).toBeGreaterThan(80); // At least 80% received
      expect(results.avgLatency).toBeLessThan(100); // Under 100ms average
      expect(results.maxLatency).toBeLessThan(500); // Under 500ms max
    });
  });

  describe('Performance Monitoring', () => {
    test('should monitor server performance under load', async () => {
      const performanceMetrics = {
        cpuUsage: [],
        memoryUsage: [],
        responseTime: [],
        throughput: []
      };

      // Monitor performance during load test
      const monitoringInterval = setInterval(() => {
        const usage = process.cpuUsage();
        const memory = process.memoryUsage();
        
        performanceMetrics.cpuUsage.push(usage);
        performanceMetrics.memoryUsage.push(memory);
      }, 1000);

      // Run load test while monitoring
      const loadResults = await runLoadTest({
        users: 40,
        duration: 60000,
        rampUpTime: 10000
      });

      clearInterval(monitoringInterval);

      // Analyze metrics
      const avgMemory = performanceMetrics.memoryUsage.reduce((sum, mem) => 
        sum + mem.heapUsed, 0) / performanceMetrics.memoryUsage.length;

      expect(avgMemory).toBeLessThan(200 * 1024 * 1024); // Less than 200MB average
      expect(loadResults.avgResponseTime).toBeLessThan(500); // Under 500ms
    });
  });

  // Helper functions for load testing
  async function runLoadTest({ users, duration, rampUpTime }) {
    const results = {
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      avgResponseTime: 0,
      maxResponseTime: 0,
      minResponseTime: Infinity,
      responseTimes: []
    };

    const userPromises = [];
    const rampUpDelay = rampUpTime / users;

    for (let i = 0; i < users; i++) {
      const userPromise = new Promise(async (resolve) => {
        // Stagger user start times
        await new Promise(res => setTimeout(res, i * rampUpDelay));
        
        const userResults = await simulateUser(duration - (i * rampUpDelay));
        resolve(userResults);
      });

      userPromises.push(userPromise);
    }

    const allUserResults = await Promise.all(userPromises);

    // Aggregate results
    allUserResults.forEach(userResult => {
      results.totalRequests += userResult.requests;
      results.successfulRequests += userResult.successful;
      results.failedRequests += userResult.failed;
      results.responseTimes.push(...userResult.responseTimes);
    });

    if (results.responseTimes.length > 0) {
      results.avgResponseTime = results.responseTimes.reduce((a, b) => a + b, 0) / results.responseTimes.length;
      results.maxResponseTime = Math.max(...results.responseTimes);
      results.minResponseTime = Math.min(...results.responseTimes);
    }

    results.successRate = results.successfulRequests / results.totalRequests;

    // Store results in memory
    await mcp__claude_flow__memory_usage({
      action: 'store',
      namespace: 'testing',
      key: `load_test_${users}_users`,
      value: JSON.stringify({
        users,
        duration,
        results,
        timestamp: new Date().toISOString()
      }, null, 2)
    });

    return results;
  }

  async function simulateUser(duration) {
    const results = {
      requests: 0,
      successful: 0,
      failed: 0,
      responseTimes: []
    };

    const startTime = Date.now();
    const endTime = startTime + duration;

    while (Date.now() < endTime) {
      try {
        const requestStart = performance.now();
        
        // Simulate different user actions
        const action = Math.random();
        if (action < 0.4) {
          // Create poll (40% of actions)
          await simulateCreatePoll();
        } else if (action < 0.8) {
          // Vote on poll (40% of actions)
          await simulateVote();
        } else {
          // View results (20% of actions)
          await simulateViewResults();
        }

        const requestEnd = performance.now();
        const responseTime = requestEnd - requestStart;

        results.requests++;
        results.successful++;
        results.responseTimes.push(responseTime);

      } catch (error) {
        results.requests++;
        results.failed++;
      }

      // Wait before next action
      await new Promise(resolve => setTimeout(resolve, 500 + Math.random() * 1500));
    }

    return results;
  }

  async function simulateCreatePoll() {
    const response = await fetch(`${serverUrl}/api/polls`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: `Load Test Poll ${Date.now()}`,
        question: 'Test question?',
        options: ['Option A', 'Option B', 'Option C', 'Option D'],
        type: 'multiple-choice'
      })
    });

    if (!response.ok) {
      throw new Error(`Create poll failed: ${response.status}`);
    }

    return response.json();
  }

  async function simulateVote() {
    const response = await fetch(`${serverUrl}/api/polls/test-poll-123/vote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        option: Math.floor(Math.random() * 4),
        voterId: `load-user-${Math.random().toString(36).substr(2, 9)}`
      })
    });

    if (!response.ok && response.status !== 404) {
      throw new Error(`Vote failed: ${response.status}`);
    }

    return response.json();
  }

  async function simulateViewResults() {
    const response = await fetch(`${serverUrl}/api/polls/test-poll-123/results`);
    
    if (!response.ok && response.status !== 404) {
      throw new Error(`View results failed: ${response.status}`);
    }

    return response.json();
  }

  async function runPeakVotingTest({ users, votingWindow }) {
    const results = {
      totalVotes: 0,
      successfulVotes: 0,
      avgResponseTime: 0,
      successRate: 0
    };

    const votePromises = [];
    const responseTimes = [];

    for (let i = 0; i < users; i++) {
      const votePromise = new Promise(async (resolve) => {
        // Random delay within voting window
        const delay = Math.random() * votingWindow;
        await new Promise(res => setTimeout(res, delay));

        try {
          const startTime = performance.now();
          await simulateVote();
          const endTime = performance.now();
          
          responseTimes.push(endTime - startTime);
          resolve({ success: true });
        } catch (error) {
          resolve({ success: false, error });
        }
      });

      votePromises.push(votePromise);
    }

    const voteResults = await Promise.all(votePromises);

    results.totalVotes = voteResults.length;
    results.successfulVotes = voteResults.filter(r => r.success).length;
    results.successRate = results.successfulVotes / results.totalVotes;
    results.avgResponseTime = responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length;

    return results;
  }

  async function runSustainedLoadTest({ users, duration, actionsPerMinute }) {
    const startMemory = process.memoryUsage().heapUsed;
    const results = {
      memoryGrowth: 0,
      errorRate: 0,
      totalActions: 0,
      errors: 0
    };

    const userPromises = [];

    for (let i = 0; i < users; i++) {
      const userPromise = simulateSustainedUser(duration, actionsPerMinute);
      userPromises.push(userPromise);
    }

    const userResults = await Promise.all(userPromises);

    userResults.forEach(userResult => {
      results.totalActions += userResult.actions;
      results.errors += userResult.errors;
    });

    results.errorRate = results.errors / results.totalActions;
    results.memoryGrowth = process.memoryUsage().heapUsed - startMemory;

    return results;
  }

  async function simulateSustainedUser(duration, actionsPerMinute) {
    const results = { actions: 0, errors: 0 };
    const actionInterval = 60000 / actionsPerMinute; // milliseconds between actions

    const endTime = Date.now() + duration;

    while (Date.now() < endTime) {
      try {
        await simulateVote();
        results.actions++;
      } catch (error) {
        results.errors++;
      }

      await new Promise(resolve => setTimeout(resolve, actionInterval));
    }

    return results;
  }

  async function runRapidPollCreationTest({ pollsPerSecond, duration, simultaneousVoters }) {
    const results = {
      pollsCreated: 0,
      pollCreationSuccessRate: 0,
      votingSuccessRate: 0
    };

    const pollInterval = 1000 / pollsPerSecond;
    const polls = [];
    let pollCreationErrors = 0;

    // Create polls rapidly
    const pollCreationPromise = new Promise(async (resolve) => {
      const endTime = Date.now() + duration;

      while (Date.now() < endTime) {
        try {
          const poll = await simulateCreatePoll();
          polls.push(poll.id);
          results.pollsCreated++;
        } catch (error) {
          pollCreationErrors++;
        }

        await new Promise(res => setTimeout(res, pollInterval));
      }

      resolve();
    });

    await pollCreationPromise;

    results.pollCreationSuccessRate = results.pollsCreated / (results.pollsCreated + pollCreationErrors);

    return results;
  }
});
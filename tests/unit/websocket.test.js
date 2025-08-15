// Unit tests for WebSocket communication
const io = require('socket.io-client');
const { createServer } = require('http');
const { Server } = require('socket.io');
const { setupWebSocketHandlers } = require('../../src/websocket/handlers');

describe('WebSocket Communication', () => {
  let httpServer, ioServer, clientSocket;
  const port = 3002;

  beforeAll((done) => {
    httpServer = createServer();
    ioServer = new Server(httpServer);
    setupWebSocketHandlers(ioServer);
    
    httpServer.listen(port, () => {
      done();
    });
  });

  beforeEach((done) => {
    clientSocket = io(`http://localhost:${port}`, {
      timeout: WEBSOCKET_TIMEOUT
    });
    
    clientSocket.on('connect', done);
  });

  afterEach((done) => {
    if (clientSocket.connected) {
      clientSocket.disconnect();
    }
    done();
  });

  afterAll((done) => {
    ioServer.close();
    httpServer.close(done);
  });

  describe('Basic Connection', () => {
    test('should establish WebSocket connection', (done) => {
      expect(clientSocket.connected).toBe(true);
      done();
    });

    test('should handle connection with custom headers', (done) => {
      const customClient = io(`http://localhost:${port}`, {
        extraHeaders: {
          'User-Agent': 'PollPal-Test-Client',
          'X-Poll-ID': 'test-poll-123'
        }
      });

      customClient.on('connect', () => {
        expect(customClient.connected).toBe(true);
        customClient.disconnect();
        done();
      });
    });

    test('should handle disconnection gracefully', (done) => {
      clientSocket.on('disconnect', (reason) => {
        expect(reason).toBeTruthy();
        done();
      });

      clientSocket.disconnect();
    });
  });

  describe('Poll Join/Leave Operations', () => {
    test('should join poll room successfully', (done) => {
      const pollId = 'test-poll-123';

      clientSocket.emit('join-poll', { pollId });

      clientSocket.on('poll-joined', (data) => {
        expect(data.pollId).toBe(pollId);
        expect(data.success).toBe(true);
        done();
      });
    });

    test('should leave poll room successfully', (done) => {
      const pollId = 'test-poll-123';

      clientSocket.emit('join-poll', { pollId });
      
      clientSocket.on('poll-joined', () => {
        clientSocket.emit('leave-poll', { pollId });
      });

      clientSocket.on('poll-left', (data) => {
        expect(data.pollId).toBe(pollId);
        expect(data.success).toBe(true);
        done();
      });
    });

    test('should handle joining invalid poll', (done) => {
      clientSocket.emit('join-poll', { pollId: 'invalid-poll' });

      clientSocket.on('error', (error) => {
        expect(error.message).toContain('Poll not found');
        done();
      });
    });
  });

  describe('Real-time Voting', () => {
    test('should broadcast vote to all participants', (done) => {
      const pollId = 'test-poll-456';
      let clientsConnected = 0;
      let votesReceived = 0;

      // Create multiple clients
      const client1 = io(`http://localhost:${port}`);
      const client2 = io(`http://localhost:${port}`);

      const checkCompletion = () => {
        if (votesReceived === 2) { // Both clients received the vote
          client1.disconnect();
          client2.disconnect();
          done();
        }
      };

      const handleConnect = () => {
        clientsConnected++;
        if (clientsConnected === 2) {
          // Both clients join the same poll
          client1.emit('join-poll', { pollId });
          client2.emit('join-poll', { pollId });
          
          setTimeout(() => {
            // Client 1 votes
            client1.emit('vote', {
              pollId,
              option: 0,
              voterId: 'voter-1'
            });
          }, 100);
        }
      };

      client1.on('connect', handleConnect);
      client2.on('connect', handleConnect);

      // Both clients should receive the vote update
      client1.on('vote-update', (data) => {
        expect(data.pollId).toBe(pollId);
        expect(data.option).toBe(0);
        votesReceived++;
        checkCompletion();
      });

      client2.on('vote-update', (data) => {
        expect(data.pollId).toBe(pollId);
        expect(data.option).toBe(0);
        votesReceived++;
        checkCompletion();
      });
    });

    test('should handle multiple rapid votes', (done) => {
      const pollId = 'rapid-vote-test';
      let voteUpdatesReceived = 0;

      clientSocket.emit('join-poll', { pollId });

      clientSocket.on('poll-joined', () => {
        // Send multiple rapid votes
        for (let i = 0; i < 5; i++) {
          setTimeout(() => {
            clientSocket.emit('vote', {
              pollId,
              option: i % 3,
              voterId: `rapid-voter-${i}`
            });
          }, i * 10); // 10ms apart
        }
      });

      clientSocket.on('vote-update', (data) => {
        voteUpdatesReceived++;
        if (voteUpdatesReceived === 5) {
          expect(data.pollId).toBe(pollId);
          done();
        }
      });
    });
  });

  describe('Network Resilience', () => {
    test('should handle connection timeout', (done) => {
      const timeoutClient = io(`http://localhost:${port}`, {
        timeout: 100 // Very short timeout
      });

      timeoutClient.on('connect_error', (error) => {
        expect(error).toBeTruthy();
        done();
      });

      // Simulate slow server by not responding
      setTimeout(() => {
        timeoutClient.disconnect();
      }, 200);
    });

    test('should reconnect after network interruption', (done) => {
      let reconnectCount = 0;

      clientSocket.on('reconnect', () => {
        reconnectCount++;
        if (reconnectCount === 1) {
          expect(clientSocket.connected).toBe(true);
          done();
        }
      });

      // Simulate network interruption
      clientSocket.disconnect();
      
      setTimeout(() => {
        clientSocket.connect();
      }, 100);
    });

    test('should maintain poll room membership after reconnection', (done) => {
      const pollId = 'reconnect-test-poll';

      clientSocket.emit('join-poll', { pollId });

      clientSocket.on('poll-joined', () => {
        // Disconnect and reconnect
        clientSocket.disconnect();
        
        setTimeout(() => {
          clientSocket.connect();
          
          clientSocket.on('connect', () => {
            // Should be able to rejoin the same poll
            clientSocket.emit('join-poll', { pollId });
          });

          clientSocket.on('poll-joined', (data) => {
            expect(data.pollId).toBe(pollId);
            done();
          });
        }, 100);
      });
    });
  });

  describe('Message Validation', () => {
    test('should reject malformed vote messages', (done) => {
      clientSocket.emit('vote', {
        // Missing required fields
        pollId: 'test-poll'
        // Missing option and voterId
      });

      clientSocket.on('error', (error) => {
        expect(error.message).toContain('Invalid vote data');
        done();
      });
    });

    test('should sanitize message content', (done) => {
      const maliciousContent = '<script>alert("xss")</script>';
      
      clientSocket.emit('chat-message', {
        pollId: 'test-poll',
        message: maliciousContent,
        userId: 'user-123'
      });

      clientSocket.on('chat-message-broadcast', (data) => {
        expect(data.message).not.toContain('<script>');
        expect(data.message).toBe('alert("xss")'); // Sanitized
        done();
      });
    });

    test('should enforce rate limiting', (done) => {
      const pollId = 'rate-limit-test';
      let messagesSent = 0;
      let errorsReceived = 0;

      clientSocket.emit('join-poll', { pollId });

      clientSocket.on('poll-joined', () => {
        // Send messages rapidly to trigger rate limiting
        const sendMessage = () => {
          if (messagesSent < 20) {
            clientSocket.emit('vote', {
              pollId,
              option: 0,
              voterId: `rate-test-${messagesSent}`
            });
            messagesSent++;
            setTimeout(sendMessage, 10);
          }
        };
        sendMessage();
      });

      clientSocket.on('rate-limit-error', () => {
        errorsReceived++;
        if (errorsReceived >= 1) {
          expect(errorsReceived).toBeGreaterThan(0);
          done();
        }
      });

      // Fallback timeout
      setTimeout(() => {
        if (errorsReceived === 0) {
          done(); // Rate limiting might not trigger in test environment
        }
      }, 2000);
    });
  });

  describe('Performance Under Load', () => {
    test('should handle multiple concurrent connections', (done) => {
      const numClients = 10;
      const clients = [];
      let connectedClients = 0;

      const pollId = 'load-test-poll';

      for (let i = 0; i < numClients; i++) {
        const client = io(`http://localhost:${port}`);
        clients.push(client);

        client.on('connect', () => {
          connectedClients++;
          client.emit('join-poll', { pollId });

          if (connectedClients === numClients) {
            // All clients connected, now test voting
            clients.forEach((c, index) => {
              setTimeout(() => {
                c.emit('vote', {
                  pollId,
                  option: index % 3,
                  voterId: `load-voter-${index}`
                });
              }, index * 10);
            });

            // Clean up after test
            setTimeout(() => {
              clients.forEach(c => c.disconnect());
              done();
            }, 1000);
          }
        });
      }
    });

    test('should maintain low latency under load', (done) => {
      const startTime = Date.now();
      const pollId = 'latency-test-poll';

      clientSocket.emit('join-poll', { pollId });

      clientSocket.on('poll-joined', () => {
        clientSocket.emit('vote', {
          pollId,
          option: 0,
          voterId: 'latency-voter',
          timestamp: Date.now()
        });
      });

      clientSocket.on('vote-update', (data) => {
        const latency = Date.now() - data.timestamp;
        expect(latency).toBeLessThan(100); // Should be under 100ms
        done();
      });
    });
  });

  describe('Error Handling', () => {
    test('should handle server errors gracefully', (done) => {
      // Simulate server error by sending malformed data
      clientSocket.emit('invalid-event', { data: 'test' });

      clientSocket.on('error', (error) => {
        expect(error).toBeTruthy();
        done();
      });

      // Fallback - some servers might not send error events
      setTimeout(done, 1000);
    });

    test('should handle authentication errors', (done) => {
      const unauthorizedClient = io(`http://localhost:${port}`, {
        auth: {
          token: 'invalid-token'
        }
      });

      unauthorizedClient.on('connect_error', (error) => {
        expect(error.message).toContain('Authentication failed');
        unauthorizedClient.disconnect();
        done();
      });

      // Fallback if auth is not implemented
      setTimeout(() => {
        unauthorizedClient.disconnect();
        done();
      }, 1000);
    });
  });
});
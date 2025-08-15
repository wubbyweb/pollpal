// Global test setup

// Mock environment variables for testing
process.env.NODE_ENV = 'test';
process.env.PORT = 0; // Use random available port
process.env.DB_PATH = ':memory:';

// Global test utilities
global.TEST_TIMEOUT = 30000;
global.WEBSOCKET_TIMEOUT = 5000;

// Setup and teardown helpers
beforeAll(async () => {
  // Global setup before all tests
  console.log('🧪 Starting PollPal Test Suite');
});

afterAll(async () => {
  // Global cleanup after all tests
  console.log('✅ PollPal Test Suite Complete');
});
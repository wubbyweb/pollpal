// Unit tests for PollPal API endpoints
const request = require('supertest');
const { createApp } = require('../../src/app');

describe('PollPal API Endpoints', () => {
  let app;

  beforeEach(async () => {
    app = createApp();
  });

  describe('POST /api/polls', () => {
    test('should create a new poll with valid data', async () => {
      const pollData = {
        title: 'Test Poll',
        question: 'What is your favorite color?',
        options: ['Red', 'Blue', 'Green', 'Yellow'],
        type: 'multiple-choice',
        allowMultiple: false,
        anonymous: true
      };

      const response = await request(app)
        .post('/api/polls')
        .send(pollData)
        .expect(201);

      expect(response.body).toHaveProperty('id');
      expect(response.body).toHaveProperty('accessCode');
      expect(response.body).toHaveProperty('qrCode');
      expect(response.body.title).toBe(pollData.title);
      expect(response.body.question).toBe(pollData.question);
      expect(response.body.options).toEqual(pollData.options);
    });

    test('should reject poll creation with invalid data', async () => {
      const invalidPollData = {
        title: '',
        question: 'What is your favorite color?',
        options: ['Red'], // Too few options
        type: 'invalid-type'
      };

      await request(app)
        .post('/api/polls')
        .send(invalidPollData)
        .expect(400);
    });

    test('should reject poll creation with missing required fields', async () => {
      const incompletePollData = {
        title: 'Test Poll'
        // Missing question and options
      };

      await request(app)
        .post('/api/polls')
        .send(incompletePollData)
        .expect(400);
    });
  });

  describe('GET /api/polls/:id', () => {
    test('should retrieve existing poll by ID', async () => {
      // First create a poll
      const pollData = {
        title: 'Test Poll',
        question: 'What is your favorite color?',
        options: ['Red', 'Blue', 'Green', 'Yellow'],
        type: 'multiple-choice'
      };

      const createResponse = await request(app)
        .post('/api/polls')
        .send(pollData)
        .expect(201);

      const pollId = createResponse.body.id;

      // Then retrieve it
      const response = await request(app)
        .get(`/api/polls/${pollId}`)
        .expect(200);

      expect(response.body.id).toBe(pollId);
      expect(response.body.title).toBe(pollData.title);
      expect(response.body.question).toBe(pollData.question);
      expect(response.body.options).toEqual(pollData.options);
    });

    test('should return 404 for non-existent poll', async () => {
      await request(app)
        .get('/api/polls/non-existent-id')
        .expect(404);
    });
  });

  describe('POST /api/polls/:id/vote', () => {
    let pollId;

    beforeEach(async () => {
      const pollData = {
        title: 'Test Poll',
        question: 'What is your favorite color?',
        options: ['Red', 'Blue', 'Green', 'Yellow'],
        type: 'multiple-choice',
        allowMultiple: false
      };

      const response = await request(app)
        .post('/api/polls')
        .send(pollData);

      pollId = response.body.id;
    });

    test('should accept valid vote', async () => {
      const voteData = {
        option: 0,
        voterId: 'voter-123'
      };

      const response = await request(app)
        .post(`/api/polls/${pollId}/vote`)
        .send(voteData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.pollId).toBe(pollId);
    });

    test('should reject invalid option index', async () => {
      const voteData = {
        option: 99, // Invalid option
        voterId: 'voter-123'
      };

      await request(app)
        .post(`/api/polls/${pollId}/vote`)
        .send(voteData)
        .expect(400);
    });

    test('should handle duplicate votes based on poll settings', async () => {
      const voteData = {
        option: 0,
        voterId: 'voter-123'
      };

      // First vote
      await request(app)
        .post(`/api/polls/${pollId}/vote`)
        .send(voteData)
        .expect(200);

      // Second vote from same voter
      const response = await request(app)
        .post(`/api/polls/${pollId}/vote`)
        .send({ ...voteData, option: 1 })
        .expect(200);

      // Should update vote, not create duplicate
      expect(response.body.success).toBe(true);
    });
  });

  describe('GET /api/polls/:id/results', () => {
    let pollId;

    beforeEach(async () => {
      const pollData = {
        title: 'Test Poll',
        question: 'What is your favorite color?',
        options: ['Red', 'Blue', 'Green', 'Yellow'],
        type: 'multiple-choice'
      };

      const response = await request(app)
        .post('/api/polls')
        .send(pollData);

      pollId = response.body.id;

      // Add some votes
      await request(app)
        .post(`/api/polls/${pollId}/vote`)
        .send({ option: 0, voterId: 'voter-1' });

      await request(app)
        .post(`/api/polls/${pollId}/vote`)
        .send({ option: 1, voterId: 'voter-2' });

      await request(app)
        .post(`/api/polls/${pollId}/vote`)
        .send({ option: 0, voterId: 'voter-3' });
    });

    test('should return poll results with vote counts', async () => {
      const response = await request(app)
        .get(`/api/polls/${pollId}/results`)
        .expect(200);

      expect(response.body.pollId).toBe(pollId);
      expect(response.body.results).toHaveLength(4); // 4 options
      expect(response.body.totalVotes).toBe(3);
      expect(response.body.results[0].votes).toBe(2); // Red got 2 votes
      expect(response.body.results[1].votes).toBe(1); // Blue got 1 vote
    });
  });

  describe('GET /api/polls/:id/export/:format', () => {
    let pollId;

    beforeEach(async () => {
      const pollData = {
        title: 'Test Poll',
        question: 'What is your favorite color?',
        options: ['Red', 'Blue', 'Green', 'Yellow'],
        type: 'multiple-choice'
      };

      const response = await request(app)
        .post('/api/polls')
        .send(pollData);

      pollId = response.body.id;
    });

    test('should export poll results as PDF', async () => {
      const response = await request(app)
        .get(`/api/polls/${pollId}/export/pdf`)
        .expect(200);

      expect(response.headers['content-type']).toContain('application/pdf');
      expect(response.headers['content-disposition']).toContain('attachment');
    });

    test('should export poll results as Excel', async () => {
      const response = await request(app)
        .get(`/api/polls/${pollId}/export/excel`)
        .expect(200);

      expect(response.headers['content-type']).toContain('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      expect(response.headers['content-disposition']).toContain('attachment');
    });

    test('should reject invalid export format', async () => {
      await request(app)
        .get(`/api/polls/${pollId}/export/invalid`)
        .expect(400);
    });
  });

  describe('DELETE /api/polls/:id', () => {
    test('should delete existing poll', async () => {
      const pollData = {
        title: 'Test Poll',
        question: 'What is your favorite color?',
        options: ['Red', 'Blue', 'Green', 'Yellow'],
        type: 'multiple-choice'
      };

      const createResponse = await request(app)
        .post('/api/polls')
        .send(pollData);

      const pollId = createResponse.body.id;

      await request(app)
        .delete(`/api/polls/${pollId}`)
        .expect(200);

      // Verify poll is deleted
      await request(app)
        .get(`/api/polls/${pollId}`)
        .expect(404);
    });

    test('should return 404 for non-existent poll', async () => {
      await request(app)
        .delete('/api/polls/non-existent-id')
        .expect(404);
    });
  });
});
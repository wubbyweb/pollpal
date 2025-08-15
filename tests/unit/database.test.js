// Unit tests for database operations
const { Database } = require('../../src/database/database');
const fs = require('fs').promises;

describe('Database Operations', () => {
  let db;
  const testDbPath = ':memory:'; // Use in-memory database for testing

  beforeEach(async () => {
    db = new Database(testDbPath);
    await db.init();
  });

  afterEach(async () => {
    if (db) {
      await db.close();
    }
  });

  describe('Poll CRUD Operations', () => {
    test('should create a new poll', async () => {
      const pollData = {
        title: 'Test Poll',
        question: 'What is your favorite color?',
        options: ['Red', 'Blue', 'Green', 'Yellow'],
        type: 'multiple-choice',
        creatorId: 'creator-123',
        allowMultiple: false,
        anonymous: true
      };

      const poll = await db.createPoll(pollData);

      expect(poll).toHaveProperty('id');
      expect(poll).toHaveProperty('accessCode');
      expect(poll.title).toBe(pollData.title);
      expect(poll.question).toBe(pollData.question);
      expect(poll.options).toEqual(pollData.options);
      expect(poll.type).toBe(pollData.type);
      expect(poll.creatorId).toBe(pollData.creatorId);
      expect(poll.allowMultiple).toBe(pollData.allowMultiple);
      expect(poll.anonymous).toBe(pollData.anonymous);
      expect(poll.active).toBe(true);
      expect(poll.createdAt).toBeInstanceOf(Date);
    });

    test('should retrieve poll by ID', async () => {
      const pollData = {
        title: 'Test Poll',
        question: 'What is your favorite color?',
        options: ['Red', 'Blue', 'Green', 'Yellow'],
        type: 'multiple-choice',
        creatorId: 'creator-123'
      };

      const createdPoll = await db.createPoll(pollData);
      const retrievedPoll = await db.getPoll(createdPoll.id);

      expect(retrievedPoll).toBeTruthy();
      expect(retrievedPoll.id).toBe(createdPoll.id);
      expect(retrievedPoll.title).toBe(pollData.title);
      expect(retrievedPoll.question).toBe(pollData.question);
    });

    test('should retrieve poll by access code', async () => {
      const pollData = {
        title: 'Test Poll',
        question: 'What is your favorite color?',
        options: ['Red', 'Blue', 'Green', 'Yellow'],
        type: 'multiple-choice',
        creatorId: 'creator-123'
      };

      const createdPoll = await db.createPoll(pollData);
      const retrievedPoll = await db.getPollByAccessCode(createdPoll.accessCode);

      expect(retrievedPoll).toBeTruthy();
      expect(retrievedPoll.id).toBe(createdPoll.id);
      expect(retrievedPoll.accessCode).toBe(createdPoll.accessCode);
    });

    test('should return null for non-existent poll', async () => {
      const poll = await db.getPoll('non-existent-id');
      expect(poll).toBeNull();
    });

    test('should update poll', async () => {
      const pollData = {
        title: 'Test Poll',
        question: 'What is your favorite color?',
        options: ['Red', 'Blue', 'Green', 'Yellow'],
        type: 'multiple-choice',
        creatorId: 'creator-123'
      };

      const createdPoll = await db.createPoll(pollData);
      
      const updateData = {
        title: 'Updated Poll Title',
        active: false
      };

      const updatedPoll = await db.updatePoll(createdPoll.id, updateData);

      expect(updatedPoll.title).toBe(updateData.title);
      expect(updatedPoll.active).toBe(updateData.active);
      expect(updatedPoll.question).toBe(pollData.question); // Unchanged
    });

    test('should delete poll', async () => {
      const pollData = {
        title: 'Test Poll',
        question: 'What is your favorite color?',
        options: ['Red', 'Blue', 'Green', 'Yellow'],
        type: 'multiple-choice',
        creatorId: 'creator-123'
      };

      const createdPoll = await db.createPoll(pollData);
      await db.deletePoll(createdPoll.id);

      const deletedPoll = await db.getPoll(createdPoll.id);
      expect(deletedPoll).toBeNull();
    });
  });

  describe('Vote Operations', () => {
    let pollId;

    beforeEach(async () => {
      const pollData = {
        title: 'Test Poll',
        question: 'What is your favorite color?',
        options: ['Red', 'Blue', 'Green', 'Yellow'],
        type: 'multiple-choice',
        creatorId: 'creator-123',
        allowMultiple: false
      };

      const poll = await db.createPoll(pollData);
      pollId = poll.id;
    });

    test('should record vote', async () => {
      const voteData = {
        pollId: pollId,
        voterId: 'voter-123',
        option: 0,
        timestamp: new Date()
      };

      const vote = await db.recordVote(voteData);

      expect(vote).toHaveProperty('id');
      expect(vote.pollId).toBe(voteData.pollId);
      expect(vote.voterId).toBe(voteData.voterId);
      expect(vote.option).toBe(voteData.option);
      expect(vote.timestamp).toBeInstanceOf(Date);
    });

    test('should update existing vote when voter votes again', async () => {
      const initialVoteData = {
        pollId: pollId,
        voterId: 'voter-123',
        option: 0
      };

      await db.recordVote(initialVoteData);

      const newVoteData = {
        pollId: pollId,
        voterId: 'voter-123',
        option: 2
      };

      const updatedVote = await db.recordVote(newVoteData);

      expect(updatedVote.option).toBe(newVoteData.option);

      const votes = await db.getVotes(pollId);
      const voterVotes = votes.filter(v => v.voterId === 'voter-123');
      expect(voterVotes).toHaveLength(1); // Should only have one vote per voter
    });

    test('should get all votes for a poll', async () => {
      const votes = [
        { pollId: pollId, voterId: 'voter-1', option: 0 },
        { pollId: pollId, voterId: 'voter-2', option: 1 },
        { pollId: pollId, voterId: 'voter-3', option: 0 }
      ];

      for (const vote of votes) {
        await db.recordVote(vote);
      }

      const retrievedVotes = await db.getVotes(pollId);

      expect(retrievedVotes).toHaveLength(3);
      expect(retrievedVotes.every(v => v.pollId === pollId)).toBe(true);
    });

    test('should get vote counts by option', async () => {
      const votes = [
        { pollId: pollId, voterId: 'voter-1', option: 0 },
        { pollId: pollId, voterId: 'voter-2', option: 1 },
        { pollId: pollId, voterId: 'voter-3', option: 0 },
        { pollId: pollId, voterId: 'voter-4', option: 2 }
      ];

      for (const vote of votes) {
        await db.recordVote(vote);
      }

      const voteCounts = await db.getVoteCounts(pollId);

      expect(voteCounts[0]).toBe(2); // Option 0: 2 votes
      expect(voteCounts[1]).toBe(1); // Option 1: 1 vote
      expect(voteCounts[2]).toBe(1); // Option 2: 1 vote
      expect(voteCounts[3]).toBe(0); // Option 3: 0 votes
    });
  });

  describe('Session Management', () => {
    test('should create session', async () => {
      const sessionData = {
        pollId: 'poll-123',
        sessionKey: 'session-key-123',
        ipAddress: '127.0.0.1',
        userAgent: 'Mozilla/5.0 Test Browser'
      };

      const session = await db.createSession(sessionData);

      expect(session).toHaveProperty('id');
      expect(session.pollId).toBe(sessionData.pollId);
      expect(session.sessionKey).toBe(sessionData.sessionKey);
      expect(session.ipAddress).toBe(sessionData.ipAddress);
      expect(session.userAgent).toBe(sessionData.userAgent);
      expect(session.active).toBe(true);
      expect(session.createdAt).toBeInstanceOf(Date);
    });

    test('should get active sessions for poll', async () => {
      const pollData = {
        title: 'Test Poll',
        question: 'What is your favorite color?',
        options: ['Red', 'Blue', 'Green', 'Yellow'],
        type: 'multiple-choice',
        creatorId: 'creator-123'
      };

      const poll = await db.createPoll(pollData);

      const sessions = [
        {
          pollId: poll.id,
          sessionKey: 'session-1',
          ipAddress: '127.0.0.1',
          userAgent: 'Browser 1'
        },
        {
          pollId: poll.id,
          sessionKey: 'session-2',
          ipAddress: '127.0.0.2',
          userAgent: 'Browser 2'
        }
      ];

      for (const sessionData of sessions) {
        await db.createSession(sessionData);
      }

      const activeSessions = await db.getActiveSessions(poll.id);

      expect(activeSessions).toHaveLength(2);
      expect(activeSessions.every(s => s.pollId === poll.id)).toBe(true);
      expect(activeSessions.every(s => s.active === true)).toBe(true);
    });

    test('should deactivate session', async () => {
      const sessionData = {
        pollId: 'poll-123',
        sessionKey: 'session-key-123',
        ipAddress: '127.0.0.1',
        userAgent: 'Mozilla/5.0 Test Browser'
      };

      const session = await db.createSession(sessionData);
      await db.deactivateSession(session.id);

      const sessions = await db.getActiveSessions('poll-123');
      expect(sessions).toHaveLength(0);
    });
  });

  describe('Database Integrity', () => {
    test('should handle concurrent operations', async () => {
      const pollData = {
        title: 'Concurrent Test Poll',
        question: 'Test question?',
        options: ['A', 'B', 'C'],
        type: 'multiple-choice',
        creatorId: 'creator-123'
      };

      const poll = await db.createPoll(pollData);

      // Simulate concurrent votes
      const votePromises = [];
      for (let i = 0; i < 10; i++) {
        votePromises.push(
          db.recordVote({
            pollId: poll.id,
            voterId: `voter-${i}`,
            option: i % 3
          })
        );
      }

      await Promise.all(votePromises);

      const votes = await db.getVotes(poll.id);
      expect(votes).toHaveLength(10);

      const voteCounts = await db.getVoteCounts(poll.id);
      expect(voteCounts[0] + voteCounts[1] + voteCounts[2]).toBe(10);
    });

    test('should handle database errors gracefully', async () => {
      // Test with invalid poll data
      await expect(
        db.createPoll({
          // Missing required fields
          title: 'Invalid Poll'
        })
      ).rejects.toThrow();
    });

    test('should validate foreign key constraints', async () => {
      // Try to record vote for non-existent poll
      await expect(
        db.recordVote({
          pollId: 'non-existent-poll',
          voterId: 'voter-123',
          option: 0
        })
      ).rejects.toThrow();
    });
  });
});
const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const QRCode = require('qrcode');
const Session = require('../models/Session');
const Question = require('../models/Question');
const Participant = require('../models/Participant');

// Create new session
router.post('/', [
  body('name').isLength({ min: 1, max: 100 }).trim().escape(),
  body('description').optional().isLength({ max: 500 }).trim().escape()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const session = await Session.create(req.body);
    
    // Generate QR code for join link
    const joinUrl = `${req.protocol}://${req.get('host')}/join/${session.join_code}`;
    const qrCode = await QRCode.toDataURL(joinUrl);
    
    res.status(201).json({
      ...session,
      join_url: joinUrl,
      qr_code: qrCode
    });
  } catch (error) {
    console.error('Error creating session:', error);
    res.status(500).json({ error: 'Failed to create session' });
  }
});

// Get session by presenter token
router.get('/presenter/:token', async (req, res) => {
  try {
    const session = await Session.findByPresenterToken(req.params.token);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }
    
    const questions = await Question.findBySessionId(session.id);
    const participantCount = await Session.getActiveParticipantCount(session.id);
    
    res.json({
      ...session,
      questions,
      participant_count: participantCount
    });
  } catch (error) {
    console.error('Error fetching session:', error);
    res.status(500).json({ error: 'Failed to fetch session' });
  }
});

// Get session by join code (for participants)
router.get('/join/:code', async (req, res) => {
  try {
    const session = await Session.findByJoinCode(req.params.code);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }
    
    // Get active question
    const questions = await Question.findBySessionId(session.id);
    const activeQuestion = questions.find(q => q.is_active);
    
    res.json({
      id: session.id,
      name: session.name,
      description: session.description,
      active_question: activeQuestion
    });
  } catch (error) {
    console.error('Error fetching session:', error);
    res.status(500).json({ error: 'Failed to fetch session' });
  }
});

// Update session
router.put('/:id', [
  body('name').optional().isLength({ min: 1, max: 100 }).trim().escape(),
  body('description').optional().isLength({ max: 500 }).trim().escape(),
  body('is_active').optional().isBoolean()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const session = await Session.update(req.params.id, req.body);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }
    
    res.json(session);
  } catch (error) {
    console.error('Error updating session:', error);
    res.status(500).json({ error: 'Failed to update session' });
  }
});

// Delete session
router.delete('/:id', async (req, res) => {
  try {
    const result = await Session.delete(req.params.id);
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Session not found' });
    }
    
    res.status(204).send();
  } catch (error) {
    console.error('Error deleting session:', error);
    res.status(500).json({ error: 'Failed to delete session' });
  }
});

// Get session statistics
router.get('/:id/stats', async (req, res) => {
  try {
    const session = await Session.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }
    
    const questions = await Question.findBySessionId(req.params.id);
    const participants = await Participant.findBySessionId(req.params.id);
    const participantStats = await Participant.getSessionStats(req.params.id);
    
    // Calculate response rates
    let totalResponses = 0;
    for (const question of questions) {
      const results = await Question.getResults(question.id);
      totalResponses += results.totalResponses;
    }
    
    res.json({
      session: {
        name: session.name,
        created_at: session.created_at
      },
      questions: {
        total: questions.length,
        active: questions.filter(q => q.is_active).length
      },
      participants: {
        total: participants.length,
        ...participantStats
      },
      responses: {
        total: totalResponses,
        average_per_question: questions.length > 0 ? (totalResponses / questions.length).toFixed(1) : 0
      }
    });
  } catch (error) {
    console.error('Error fetching session stats:', error);
    res.status(500).json({ error: 'Failed to fetch session statistics' });
  }
});

module.exports = router;
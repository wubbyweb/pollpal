const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const Participant = require('../models/Participant');
const Response = require('../models/Response');
const Session = require('../models/Session');

// Join session as participant
router.post('/join', [
  body('session_id').isUUID(),
  body('name').optional().isLength({ min: 1, max: 50 }).trim().escape()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const participant = await Participant.create(req.body);
    
    // Emit to session room that new participant joined
    const participantCount = await Session.getActiveParticipantCount(req.body.session_id);
    req.app.get('io').to(`session-${req.body.session_id}`).emit('participant-joined', {
      participant,
      count: participantCount
    });
    
    res.status(201).json(participant);
  } catch (error) {
    console.error('Error joining session:', error);
    res.status(500).json({ error: 'Failed to join session' });
  }
});

// Get participants by session
router.get('/session/:sessionId', async (req, res) => {
  try {
    const participants = await Participant.findBySessionId(req.params.sessionId);
    res.json(participants);
  } catch (error) {
    console.error('Error fetching participants:', error);
    res.status(500).json({ error: 'Failed to fetch participants' });
  }
});

// Get participant by ID
router.get('/:id', async (req, res) => {
  try {
    const participant = await Participant.findById(req.params.id);
    if (!participant) {
      return res.status(404).json({ error: 'Participant not found' });
    }
    
    res.json(participant);
  } catch (error) {
    console.error('Error fetching participant:', error);
    res.status(500).json({ error: 'Failed to fetch participant' });
  }
});

// Update participant
router.put('/:id', [
  body('name').optional().isLength({ min: 1, max: 50 }).trim().escape()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const participant = await Participant.update(req.params.id, req.body);
    if (!participant) {
      return res.status(404).json({ error: 'Participant not found' });
    }
    
    res.json(participant);
  } catch (error) {
    console.error('Error updating participant:', error);
    res.status(500).json({ error: 'Failed to update participant' });
  }
});

// Get participant's responses
router.get('/:id/responses/:sessionId', async (req, res) => {
  try {
    const responses = await Response.getParticipantResponses(req.params.id, req.params.sessionId);
    res.json(responses);
  } catch (error) {
    console.error('Error fetching participant responses:', error);
    res.status(500).json({ error: 'Failed to fetch responses' });
  }
});

// Remove participant from session
router.delete('/:id', async (req, res) => {
  try {
    const participant = await Participant.findById(req.params.id);
    if (!participant) {
      return res.status(404).json({ error: 'Participant not found' });
    }
    
    await Participant.delete(req.params.id);
    
    // Emit to session room that participant left
    const participantCount = await Session.getActiveParticipantCount(participant.session_id);
    req.app.get('io').to(`session-${participant.session_id}`).emit('participant-left', {
      participant_id: req.params.id,
      count: participantCount
    });
    
    res.status(204).send();
  } catch (error) {
    console.error('Error removing participant:', error);
    res.status(500).json({ error: 'Failed to remove participant' });
  }
});

module.exports = router;
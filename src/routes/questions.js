const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const Question = require('../models/Question');
const Response = require('../models/Response');

// Create new question
router.post('/', [
  body('session_id').isUUID(),
  body('type').isIn(['multiple-choice', 'quiz', 'word-cloud', 'ranking', 'scale', 'open-ended', 'qa']),
  body('title').isLength({ min: 1, max: 500 }).trim().escape(),
  body('options').optional().isArray(),
  body('settings').optional().isObject()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const question = await Question.create(req.body);
    
    // Emit to session room that new question was created
    req.app.get('io').to(`session-${req.body.session_id}`).emit('question-created', question);
    
    res.status(201).json(question);
  } catch (error) {
    console.error('Error creating question:', error);
    res.status(500).json({ error: 'Failed to create question' });
  }
});

// Get questions by session
router.get('/session/:sessionId', async (req, res) => {
  try {
    const questions = await Question.findBySessionId(req.params.sessionId);
    res.json(questions);
  } catch (error) {
    console.error('Error fetching questions:', error);
    res.status(500).json({ error: 'Failed to fetch questions' });
  }
});

// Get question by ID
router.get('/:id', async (req, res) => {
  try {
    const question = await Question.findById(req.params.id);
    if (!question) {
      return res.status(404).json({ error: 'Question not found' });
    }
    
    res.json(question);
  } catch (error) {
    console.error('Error fetching question:', error);
    res.status(500).json({ error: 'Failed to fetch question' });
  }
});

// Update question
router.put('/:id', [
  body('title').optional().isLength({ min: 1, max: 500 }).trim().escape(),
  body('options').optional().isArray(),
  body('settings').optional().isObject(),
  body('position').optional().isInt()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const question = await Question.update(req.params.id, req.body);
    if (!question) {
      return res.status(404).json({ error: 'Question not found' });
    }
    
    // Emit update to session room
    req.app.get('io').to(`session-${question.session_id}`).emit('question-updated', question);
    
    res.json(question);
  } catch (error) {
    console.error('Error updating question:', error);
    res.status(500).json({ error: 'Failed to update question' });
  }
});

// Activate question
router.post('/:id/activate', async (req, res) => {
  try {
    const question = await Question.activate(req.params.id);
    if (!question) {
      return res.status(404).json({ error: 'Question not found' });
    }
    
    // Emit to session room that question is now active
    req.app.get('io').to(`session-${question.session_id}`).emit('question-activated', question);
    
    res.json(question);
  } catch (error) {
    console.error('Error activating question:', error);
    res.status(500).json({ error: 'Failed to activate question' });
  }
});

// Deactivate question
router.post('/:id/deactivate', async (req, res) => {
  try {
    const question = await Question.deactivate(req.params.id);
    if (!question) {
      return res.status(404).json({ error: 'Question not found' });
    }
    
    // Emit to session room that question is now deactivated
    req.app.get('io').to(`session-${question.session_id}`).emit('question-deactivated', question);
    
    res.json(question);
  } catch (error) {
    console.error('Error deactivating question:', error);
    res.status(500).json({ error: 'Failed to deactivate question' });
  }
});

// Get question results
router.get('/:id/results', async (req, res) => {
  try {
    const results = await Question.getResults(req.params.id);
    if (!results) {
      return res.status(404).json({ error: 'Question not found' });
    }
    
    res.json(results);
  } catch (error) {
    console.error('Error fetching results:', error);
    res.status(500).json({ error: 'Failed to fetch results' });
  }
});

// Submit response to question
router.post('/:id/respond', [
  body('participant_id').isUUID(),
  body('answer').exists()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const question = await Question.findById(req.params.id);
    if (!question) {
      return res.status(404).json({ error: 'Question not found' });
    }
    
    if (!question.is_active) {
      return res.status(400).json({ error: 'Question is not active' });
    }

    // Check if participant already responded (for single-response questions)
    const existingResponse = await Response.findByParticipant(req.body.participant_id, req.params.id);
    if (existingResponse && !question.settings.allowMultiple) {
      // Update existing response
      await Response.update(existingResponse.id, { answer: req.body.answer });
    } else {
      // Create new response
      await Response.create({
        question_id: req.params.id,
        participant_id: req.body.participant_id,
        answer: req.body.answer
      });
    }
    
    // Get updated results and emit to session room
    const results = await Question.getResults(req.params.id);
    req.app.get('io').to(`session-${question.session_id}`).emit('results-updated', {
      question_id: req.params.id,
      results: results.summary,
      total_responses: results.totalResponses
    });
    
    res.status(201).json({ message: 'Response recorded successfully' });
  } catch (error) {
    console.error('Error submitting response:', error);
    res.status(500).json({ error: 'Failed to submit response' });
  }
});

// Delete question
router.delete('/:id', async (req, res) => {
  try {
    const question = await Question.findById(req.params.id);
    if (!question) {
      return res.status(404).json({ error: 'Question not found' });
    }
    
    // Delete associated responses first
    await Response.deleteByQuestion(req.params.id);
    
    // Delete question
    await Question.delete(req.params.id);
    
    // Emit to session room that question was deleted
    req.app.get('io').to(`session-${question.session_id}`).emit('question-deleted', { id: req.params.id });
    
    res.status(204).send();
  } catch (error) {
    console.error('Error deleting question:', error);
    res.status(500).json({ error: 'Failed to delete question' });
  }
});

module.exports = router;
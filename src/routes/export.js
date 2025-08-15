const express = require('express');
const router = express.Router();
const Session = require('../models/Session');
const Question = require('../models/Question');
const Response = require('../models/Response');
const Participant = require('../models/Participant');

// Export session data as JSON
router.get('/session/:id/json', async (req, res) => {
  try {
    const session = await Session.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    const questions = await Question.findBySessionId(req.params.id);
    const participants = await Participant.findBySessionId(req.params.id);
    
    // Get detailed results for each question
    const questionsWithResults = await Promise.all(
      questions.map(async (question) => {
        const results = await Question.getResults(question.id);
        return {
          ...question,
          results
        };
      })
    );

    const exportData = {
      session: {
        name: session.name,
        description: session.description,
        created_at: session.created_at,
        join_code: session.join_code
      },
      participants: participants.map(p => ({
        id: p.id,
        name: p.name,
        joined_at: p.joined_at
      })),
      questions: questionsWithResults,
      summary: {
        total_participants: participants.length,
        total_questions: questions.length,
        total_responses: questionsWithResults.reduce((sum, q) => sum + q.results.totalResponses, 0)
      }
    };

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="pollpal-session-${session.join_code}-${new Date().toISOString().split('T')[0]}.json"`);
    res.json(exportData);
  } catch (error) {
    console.error('Error exporting session data:', error);
    res.status(500).json({ error: 'Failed to export session data' });
  }
});

// Export session data as CSV
router.get('/session/:id/csv', async (req, res) => {
  try {
    const session = await Session.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    const questions = await Question.findBySessionId(req.params.id);
    const participants = await Participant.findBySessionId(req.params.id);
    
    let csv = 'Session,Question,Question Type,Participant,Response,Submitted At\n';
    
    for (const question of questions) {
      const responses = await Response.findByQuestionId(question.id);
      
      for (const response of responses) {
        const participant = participants.find(p => p.id === response.participant_id);
        const participantName = participant ? participant.name : 'Unknown';
        
        // Handle different answer formats
        let answerText = '';
        if (typeof response.answer === 'string') {
          answerText = response.answer;
        } else if (Array.isArray(response.answer)) {
          answerText = response.answer.join('; ');
        } else {
          answerText = JSON.stringify(response.answer);
        }
        
        csv += `"${session.name}","${question.title}","${question.type}","${participantName}","${answerText}","${response.submitted_at}"\n`;
      }
    }

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="pollpal-session-${session.join_code}-${new Date().toISOString().split('T')[0]}.csv"`);
    res.send(csv);
  } catch (error) {
    console.error('Error exporting CSV:', error);
    res.status(500).json({ error: 'Failed to export CSV data' });
  }
});

// Export question results as JSON
router.get('/question/:id/json', async (req, res) => {
  try {
    const results = await Question.getResults(req.params.id);
    if (!results) {
      return res.status(404).json({ error: 'Question not found' });
    }

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="pollpal-question-${req.params.id}-${new Date().toISOString().split('T')[0]}.json"`);
    res.json(results);
  } catch (error) {
    console.error('Error exporting question results:', error);
    res.status(500).json({ error: 'Failed to export question results' });
  }
});

// Generate session summary report
router.get('/session/:id/report', async (req, res) => {
  try {
    const session = await Session.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    const questions = await Question.findBySessionId(req.params.id);
    const participants = await Participant.findBySessionId(req.params.id);
    
    // Calculate engagement metrics
    let totalResponses = 0;
    let questionStats = [];
    
    for (const question of questions) {
      const results = await Question.getResults(question.id);
      totalResponses += results.totalResponses;
      
      questionStats.push({
        title: question.title,
        type: question.type,
        responses: results.totalResponses,
        response_rate: participants.length > 0 ? 
          ((results.totalResponses / participants.length) * 100).toFixed(1) + '%' : '0%'
      });
    }

    const report = {
      session_info: {
        name: session.name,
        description: session.description,
        created_at: session.created_at,
        duration: calculateSessionDuration(session.created_at)
      },
      participation_summary: {
        total_participants: participants.length,
        total_questions: questions.length,
        total_responses: totalResponses,
        average_responses_per_question: questions.length > 0 ? 
          (totalResponses / questions.length).toFixed(1) : 0,
        overall_engagement_rate: participants.length > 0 && questions.length > 0 ?
          ((totalResponses / (participants.length * questions.length)) * 100).toFixed(1) + '%' : '0%'
      },
      question_breakdown: questionStats,
      top_participants: await getTopParticipants(req.params.id, participants),
      generated_at: new Date().toISOString()
    };

    res.json(report);
  } catch (error) {
    console.error('Error generating report:', error);
    res.status(500).json({ error: 'Failed to generate report' });
  }
});

// Helper function to calculate session duration
function calculateSessionDuration(createdAt) {
  const start = new Date(createdAt);
  const now = new Date();
  const diffMs = now - start;
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffMinutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
  
  if (diffHours > 0) {
    return `${diffHours}h ${diffMinutes}m`;
  } else {
    return `${diffMinutes}m`;
  }
}

// Helper function to get top participants by response count
async function getTopParticipants(sessionId, participants) {
  const participantResponses = [];
  
  for (const participant of participants) {
    const responses = await Response.getParticipantResponses(participant.id, sessionId);
    participantResponses.push({
      name: participant.name,
      response_count: responses.length,
      joined_at: participant.joined_at
    });
  }
  
  return participantResponses
    .sort((a, b) => b.response_count - a.response_count)
    .slice(0, 10);
}

module.exports = router;
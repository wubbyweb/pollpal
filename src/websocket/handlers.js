const db = require('../../config/database');
const { v4: uuidv4 } = require('uuid');

class WebSocketHandlers {
  constructor(io) {
    this.io = io;
    this.sessions = new Map(); // Track active sessions
    this.participants = new Map(); // Track participants
  }

  setupHandlers() {
    this.io.on('connection', (socket) => {
      console.log('Client connected:', socket.id);

      // Join session as presenter
      socket.on('join-presenter', async (data) => {
        try {
          const { token } = data;
          const session = await db.get('SELECT * FROM sessions WHERE presenter_token = ?', [token]);
          
          if (session) {
            socket.join(`presenter-${session.id}`);
            socket.sessionId = session.id;
            socket.role = 'presenter';
            
            // Send current session state
            const questions = await db.all('SELECT * FROM questions WHERE session_id = ? ORDER BY position', [session.id]);
            const participantCount = await this.getParticipantCount(session.id);
            
            socket.emit('session-joined', {
              session,
              questions,
              participantCount
            });
          } else {
            socket.emit('error', { message: 'Invalid presenter token' });
          }
        } catch (error) {
          console.error('Error joining presenter:', error);
          socket.emit('error', { message: 'Failed to join session' });
        }
      });

      // Join session as participant
      socket.on('join-participant', async (data) => {
        try {
          const { code, name } = data;
          const session = await db.get('SELECT * FROM sessions WHERE join_code = ? AND is_active = 1', [code]);
          
          if (session) {
            // Create participant record
            const participantId = uuidv4();
            await db.run('INSERT INTO participants (id, session_id, name) VALUES (?, ?, ?)', 
              [participantId, session.id, name || 'Anonymous']);
            
            socket.join(`session-${session.id}`);
            socket.sessionId = session.id;
            socket.participantId = participantId;
            socket.role = 'participant';
            
            this.participants.set(socket.id, {
              id: participantId,
              name: name || 'Anonymous',
              sessionId: session.id
            });

            // Get active question
            const activeQuestion = await db.get('SELECT * FROM questions WHERE session_id = ? AND is_active = 1', [session.id]);
            
            socket.emit('participant-joined', {
              session: { id: session.id, name: session.name },
              participantId,
              activeQuestion
            });

            // Notify presenter of new participant
            const participantCount = await this.getParticipantCount(session.id);
            this.io.to(`presenter-${session.id}`).emit('participant-count', participantCount);
            
          } else {
            socket.emit('error', { message: 'Invalid session code or session not active' });
          }
        } catch (error) {
          console.error('Error joining participant:', error);
          socket.emit('error', { message: 'Failed to join session' });
        }
      });

      // Activate question
      socket.on('activate-question', async (data) => {
        try {
          if (socket.role !== 'presenter') {
            socket.emit('error', { message: 'Only presenters can activate questions' });
            return;
          }

          const { questionId } = data;
          
          // Deactivate all other questions in session
          await db.run('UPDATE questions SET is_active = 0 WHERE session_id = ?', [socket.sessionId]);
          
          // Activate the selected question
          await db.run('UPDATE questions SET is_active = 1 WHERE id = ?', [questionId]);
          
          const question = await db.get('SELECT * FROM questions WHERE id = ?', [questionId]);
          
          // Notify all participants
          this.io.to(`session-${socket.sessionId}`).emit('question-activated', question);
          
          // Notify presenter
          socket.emit('question-activated', question);
          
        } catch (error) {
          console.error('Error activating question:', error);
          socket.emit('error', { message: 'Failed to activate question' });
        }
      });

      // Submit response
      socket.on('submit-response', async (data) => {
        try {
          if (socket.role !== 'participant') {
            socket.emit('error', { message: 'Only participants can submit responses' });
            return;
          }

          const { questionId, answer } = data;
          const responseId = uuidv4();
          
          // Check if question is active
          const question = await db.get('SELECT * FROM questions WHERE id = ? AND is_active = 1', [questionId]);
          
          if (!question) {
            socket.emit('error', { message: 'Question not active' });
            return;
          }

          // Save response
          await db.run('INSERT INTO responses (id, question_id, participant_id, answer) VALUES (?, ?, ?, ?)',
            [responseId, questionId, socket.participantId, JSON.stringify(answer)]);

          // Get updated response counts
          const responses = await this.getResponseSummary(questionId);
          
          // Notify presenter of new response
          this.io.to(`presenter-${socket.sessionId}`).emit('response-update', {
            questionId,
            responses
          });

          socket.emit('response-submitted', { responseId });
          
        } catch (error) {
          console.error('Error submitting response:', error);
          socket.emit('error', { message: 'Failed to submit response' });
        }
      });

      // Handle disconnect
      socket.on('disconnect', () => {
        console.log('Client disconnected:', socket.id);
        
        if (socket.role === 'participant' && socket.sessionId) {
          this.participants.delete(socket.id);
          
          // Update participant count for presenter
          this.getParticipantCount(socket.sessionId).then(count => {
            this.io.to(`presenter-${socket.sessionId}`).emit('participant-count', count);
          });
        }
      });
    });
  }

  async getParticipantCount(sessionId) {
    const result = await db.get('SELECT COUNT(*) as count FROM participants WHERE session_id = ?', [sessionId]);
    return result.count;
  }

  async getResponseSummary(questionId) {
    const responses = await db.all('SELECT answer FROM responses WHERE question_id = ?', [questionId]);
    const question = await db.get('SELECT * FROM questions WHERE id = ?', [questionId]);
    
    if (question.type === 'multiple-choice') {
      const options = JSON.parse(question.options || '[]');
      const summary = {};
      
      options.forEach(option => {
        summary[option] = 0;
      });
      
      responses.forEach(response => {
        const answer = JSON.parse(response.answer);
        if (Array.isArray(answer)) {
          answer.forEach(a => {
            if (summary.hasOwnProperty(a)) {
              summary[a]++;
            }
          });
        } else if (summary.hasOwnProperty(answer)) {
          summary[answer]++;
        }
      });
      
      return summary;
    }
    
    return responses.map(r => JSON.parse(r.answer));
  }
}

function setupWebSocketHandlers(io) {
  const handlers = new WebSocketHandlers(io);
  handlers.setupHandlers();
  return handlers;
}

module.exports = { setupWebSocketHandlers, WebSocketHandlers };
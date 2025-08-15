const { Server } = require('socket.io');
const Session = require('../models/Session');
const Question = require('../models/Question');
const Participant = require('../models/Participant');

class SocketManager {
  constructor(server) {
    this.io = new Server(server, {
      cors: {
        origin: process.env.ALLOWED_ORIGINS?.split(',') || ["http://localhost:3000"],
        methods: ["GET", "POST"],
        credentials: true
      },
      transports: ['websocket', 'polling'],
      pingTimeout: 60000,
      pingInterval: 25000
    });
    
    this.sessions = new Map(); // sessionId -> Set of socket ids
    this.participants = new Map(); // participantId -> socket id
    this.presenters = new Map(); // sessionId -> socket id
    
    this.setupEventHandlers();
  }

  setupEventHandlers() {
    this.io.on('connection', (socket) => {
      console.log('Client connected:', socket.id);
      
      // Handle presenter joining
      socket.on('join-presenter', async (data) => {
        try {
          const { presenterToken } = data;
          const session = await Session.findByPresenterToken(presenterToken);
          
          if (session) {
            socket.join(`session-${session.id}`);
            socket.join(`presenter-${session.id}`);
            this.presenters.set(session.id, socket.id);
            socket.sessionId = session.id;
            socket.role = 'presenter';
            
            // Send current session state
            const questions = await Question.findBySessionId(session.id);
            const participantCount = await this.getParticipantCount(session.id);
            
            socket.emit('session-state', {
              session,
              questions,
              participant_count: participantCount
            });
            
            console.log(`Presenter joined session: ${session.id}`);
          } else {
            socket.emit('error', { message: 'Invalid presenter token' });
          }
        } catch (error) {
          console.error('Error joining as presenter:', error);
          socket.emit('error', { message: 'Failed to join as presenter' });
        }
      });

      // Handle participant joining
      socket.on('join-participant', async (data) => {
        try {
          const { sessionId, participantId, joinCode } = data;
          let session;
          
          if (joinCode) {
            session = await Session.findByJoinCode(joinCode);
          } else if (sessionId) {
            session = await Session.findById(sessionId);
          }
          
          if (session && session.is_active) {
            socket.join(`session-${session.id}`);
            this.participants.set(participantId, socket.id);
            socket.sessionId = session.id;
            socket.participantId = participantId;
            socket.role = 'participant';
            
            // Add to session participants tracking
            if (!this.sessions.has(session.id)) {
              this.sessions.set(session.id, new Set());
            }
            this.sessions.get(session.id).add(socket.id);
            
            // Get active question
            const questions = await Question.findBySessionId(session.id);
            const activeQuestion = questions.find(q => q.is_active);
            
            socket.emit('joined-session', {
              session: {
                id: session.id,
                name: session.name,
                description: session.description
              },
              active_question: activeQuestion
            });
            
            // Notify presenters of new participant
            this.io.to(`presenter-${session.id}`).emit('participant-joined', {
              participant_id: participantId,
              count: await this.getParticipantCount(session.id)
            });
            
            console.log(`Participant ${participantId} joined session: ${session.id}`);
          } else {
            socket.emit('error', { message: 'Session not found or inactive' });
          }
        } catch (error) {
          console.error('Error joining as participant:', error);
          socket.emit('error', { message: 'Failed to join session' });
        }
      });

      // Handle real-time response submission
      socket.on('submit-response', async (data) => {
        try {
          const { questionId, answer } = data;
          
          if (socket.role !== 'participant' || !socket.participantId) {
            socket.emit('error', { message: 'Unauthorized' });
            return;
          }

          const question = await Question.findById(questionId);
          if (!question || !question.is_active) {
            socket.emit('error', { message: 'Question not found or inactive' });
            return;
          }

          // This would typically go through the API route, but for real-time updates
          // we can emit immediately and let the client handle the API call
          socket.emit('response-acknowledged', { questionId });
          
          // Emit to presenter that there's new response activity
          this.io.to(`presenter-${question.session_id}`).emit('response-activity', {
            question_id: questionId,
            participant_count: await this.getParticipantCount(question.session_id)
          });
          
        } catch (error) {
          console.error('Error handling response submission:', error);
          socket.emit('error', { message: 'Failed to submit response' });
        }
      });

      // Handle presenter controls
      socket.on('activate-question', async (data) => {
        try {
          const { questionId } = data;
          
          if (socket.role !== 'presenter') {
            socket.emit('error', { message: 'Unauthorized' });
            return;
          }

          const question = await Question.activate(questionId);
          if (question) {
            // Notify all participants in the session
            this.io.to(`session-${question.session_id}`).emit('question-activated', question);
            console.log(`Question activated: ${questionId}`);
          }
        } catch (error) {
          console.error('Error activating question:', error);
          socket.emit('error', { message: 'Failed to activate question' });
        }
      });

      socket.on('deactivate-question', async (data) => {
        try {
          const { questionId } = data;
          
          if (socket.role !== 'presenter') {
            socket.emit('error', { message: 'Unauthorized' });
            return;
          }

          const question = await Question.deactivate(questionId);
          if (question) {
            // Notify all participants in the session
            this.io.to(`session-${question.session_id}`).emit('question-deactivated', question);
            console.log(`Question deactivated: ${questionId}`);
          }
        } catch (error) {
          console.error('Error deactivating question:', error);
          socket.emit('error', { message: 'Failed to deactivate question' });
        }
      });

      // Handle disconnect
      socket.on('disconnect', () => {
        console.log('Client disconnected:', socket.id);
        
        if (socket.sessionId) {
          // Remove from session tracking
          if (this.sessions.has(socket.sessionId)) {
            this.sessions.get(socket.sessionId).delete(socket.id);
            if (this.sessions.get(socket.sessionId).size === 0) {
              this.sessions.delete(socket.sessionId);
            }
          }
          
          // Remove from participants or presenters
          if (socket.role === 'participant' && socket.participantId) {
            this.participants.delete(socket.participantId);
            
            // Notify presenters of participant leaving
            this.io.to(`presenter-${socket.sessionId}`).emit('participant-left', {
              participant_id: socket.participantId,
              count: this.getParticipantCount(socket.sessionId)
            });
          } else if (socket.role === 'presenter') {
            this.presenters.delete(socket.sessionId);
          }
        }
      });

      // Handle ping for connection health
      socket.on('ping', () => {
        socket.emit('pong');
      });
    });
  }

  async getParticipantCount(sessionId) {
    try {
      return await Session.getActiveParticipantCount(sessionId);
    } catch (error) {
      console.error('Error getting participant count:', error);
      return 0;
    }
  }

  // Broadcast to all participants in a session
  broadcastToSession(sessionId, event, data) {
    this.io.to(`session-${sessionId}`).emit(event, data);
  }

  // Broadcast to presenter in a session
  broadcastToPresenter(sessionId, event, data) {
    this.io.to(`presenter-${sessionId}`).emit(event, data);
  }

  // Get connected participant count for a session
  getConnectedParticipantCount(sessionId) {
    return this.sessions.get(sessionId)?.size || 0;
  }
}

module.exports = SocketManager;
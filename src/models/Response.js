const { v4: uuidv4 } = require('uuid');
const db = require('../../config/database');

class Response {
  static async create(data) {
    const id = uuidv4();
    
    const result = await db.run(
      'INSERT INTO responses (id, question_id, participant_id, answer) VALUES (?, ?, ?, ?)',
      [id, data.question_id, data.participant_id, JSON.stringify(data.answer)]
    );
    
    return this.findById(id);
  }

  static async findById(id) {
    const response = await db.get('SELECT * FROM responses WHERE id = ?', [id]);
    if (response) {
      response.answer = JSON.parse(response.answer);
    }
    return response;
  }

  static async findByQuestionId(questionId) {
    const responses = await db.all(
      'SELECT * FROM responses WHERE question_id = ? ORDER BY submitted_at DESC',
      [questionId]
    );
    
    return responses.map(r => ({
      ...r,
      answer: JSON.parse(r.answer)
    }));
  }

  static async findByParticipant(participantId, questionId) {
    const response = await db.get(
      'SELECT * FROM responses WHERE participant_id = ? AND question_id = ?',
      [participantId, questionId]
    );
    
    if (response) {
      response.answer = JSON.parse(response.answer);
    }
    return response;
  }

  static async update(id, data) {
    await db.run(
      'UPDATE responses SET answer = ? WHERE id = ?',
      [JSON.stringify(data.answer), id]
    );
    
    return this.findById(id);
  }

  static async delete(id) {
    return await db.run('DELETE FROM responses WHERE id = ?', [id]);
  }

  static async deleteByQuestion(questionId) {
    return await db.run('DELETE FROM responses WHERE question_id = ?', [questionId]);
  }

  static async getResponseCount(questionId) {
    const result = await db.get(
      'SELECT COUNT(*) as count FROM responses WHERE question_id = ?',
      [questionId]
    );
    return result ? result.count : 0;
  }

  static async getParticipantResponses(participantId, sessionId) {
    const responses = await db.all(`
      SELECT r.*, q.title, q.type 
      FROM responses r 
      JOIN questions q ON r.question_id = q.id 
      WHERE r.participant_id = ? AND q.session_id = ?
      ORDER BY r.submitted_at DESC
    `, [participantId, sessionId]);
    
    return responses.map(r => ({
      ...r,
      answer: JSON.parse(r.answer)
    }));
  }
}

module.exports = Response;
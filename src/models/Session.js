const { v4: uuidv4 } = require('uuid');
const db = require('../../config/database');

class Session {
  static async create(data) {
    const id = uuidv4();
    const presenterToken = uuidv4();
    const joinCode = this.generateJoinCode();
    
    const result = await db.run(
      'INSERT INTO sessions (id, name, description, presenter_token, join_code) VALUES (?, ?, ?, ?, ?)',
      [id, data.name, data.description || '', presenterToken, joinCode]
    );
    
    return this.findById(id);
  }

  static async findById(id) {
    return await db.get('SELECT * FROM sessions WHERE id = ?', [id]);
  }

  static async findByJoinCode(joinCode) {
    return await db.get('SELECT * FROM sessions WHERE join_code = ? AND is_active = 1', [joinCode]);
  }

  static async findByPresenterToken(token) {
    return await db.get('SELECT * FROM sessions WHERE presenter_token = ? AND is_active = 1', [token]);
  }

  static async update(id, data) {
    const sets = [];
    const values = [];
    
    if (data.name) {
      sets.push('name = ?');
      values.push(data.name);
    }
    if (data.description !== undefined) {
      sets.push('description = ?');
      values.push(data.description);
    }
    if (data.is_active !== undefined) {
      sets.push('is_active = ?');
      values.push(data.is_active);
    }
    
    sets.push('updated_at = CURRENT_TIMESTAMP');
    values.push(id);
    
    await db.run(
      `UPDATE sessions SET ${sets.join(', ')} WHERE id = ?`,
      values
    );
    
    return this.findById(id);
  }

  static async delete(id) {
    return await db.run('DELETE FROM sessions WHERE id = ?', [id]);
  }

  static generateJoinCode() {
    // Generate 6-character alphanumeric code
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let result = '';
    for (let i = 0; i < 6; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  }

  static async getActiveParticipantCount(sessionId) {
    const result = await db.get(
      'SELECT COUNT(*) as count FROM participants WHERE session_id = ?',
      [sessionId]
    );
    return result ? result.count : 0;
  }
}

module.exports = Session;
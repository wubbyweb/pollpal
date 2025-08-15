const { v4: uuidv4 } = require('uuid');
const db = require('../../config/database');

class Participant {
  static async create(data) {
    const id = uuidv4();
    
    const result = await db.run(
      'INSERT INTO participants (id, session_id, name) VALUES (?, ?, ?)',
      [id, data.session_id, data.name || `Anonymous-${Date.now()}`]
    );
    
    return this.findById(id);
  }

  static async findById(id) {
    return await db.get('SELECT * FROM participants WHERE id = ?', [id]);
  }

  static async findBySessionId(sessionId) {
    return await db.all(
      'SELECT * FROM participants WHERE session_id = ? ORDER BY joined_at DESC',
      [sessionId]
    );
  }

  static async update(id, data) {
    const sets = [];
    const values = [];
    
    if (data.name) {
      sets.push('name = ?');
      values.push(data.name);
    }
    
    values.push(id);
    
    if (sets.length > 0) {
      await db.run(
        `UPDATE participants SET ${sets.join(', ')} WHERE id = ?`,
        values
      );
    }
    
    return this.findById(id);
  }

  static async delete(id) {
    return await db.run('DELETE FROM participants WHERE id = ?', [id]);
  }

  static async getSessionStats(sessionId) {
    const stats = await db.get(`
      SELECT 
        COUNT(*) as total_participants,
        COUNT(DISTINCT DATE(joined_at)) as active_days
      FROM participants 
      WHERE session_id = ?
    `, [sessionId]);
    
    return stats || { total_participants: 0, active_days: 0 };
  }
}

module.exports = Participant;
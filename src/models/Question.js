const { v4: uuidv4 } = require('uuid');
const db = require('../../config/database');

class Question {
  static async create(data) {
    const id = uuidv4();
    
    const result = await db.run(
      'INSERT INTO questions (id, session_id, type, title, options, settings, position) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [
        id,
        data.session_id,
        data.type,
        data.title,
        JSON.stringify(data.options || []),
        JSON.stringify(data.settings || {}),
        data.position || 0
      ]
    );
    
    return this.findById(id);
  }

  static async findById(id) {
    const question = await db.get('SELECT * FROM questions WHERE id = ?', [id]);
    if (question) {
      question.options = JSON.parse(question.options || '[]');
      question.settings = JSON.parse(question.settings || '{}');
    }
    return question;
  }

  static async findBySessionId(sessionId) {
    const questions = await db.all(
      'SELECT * FROM questions WHERE session_id = ? ORDER BY position ASC',
      [sessionId]
    );
    
    return questions.map(q => ({
      ...q,
      options: JSON.parse(q.options || '[]'),
      settings: JSON.parse(q.settings || '{}')
    }));
  }

  static async update(id, data) {
    const sets = [];
    const values = [];
    
    if (data.title) {
      sets.push('title = ?');
      values.push(data.title);
    }
    if (data.options) {
      sets.push('options = ?');
      values.push(JSON.stringify(data.options));
    }
    if (data.settings) {
      sets.push('settings = ?');
      values.push(JSON.stringify(data.settings));
    }
    if (data.position !== undefined) {
      sets.push('position = ?');
      values.push(data.position);
    }
    if (data.is_active !== undefined) {
      sets.push('is_active = ?');
      values.push(data.is_active);
    }
    
    values.push(id);
    
    await db.run(
      `UPDATE questions SET ${sets.join(', ')} WHERE id = ?`,
      values
    );
    
    return this.findById(id);
  }

  static async activate(id) {
    // Deactivate all questions in the session first
    const question = await this.findById(id);
    if (question) {
      await db.run(
        'UPDATE questions SET is_active = 0 WHERE session_id = ?',
        [question.session_id]
      );
      
      // Activate the specific question
      await db.run('UPDATE questions SET is_active = 1 WHERE id = ?', [id]);
    }
    
    return this.findById(id);
  }

  static async deactivate(id) {
    await db.run('UPDATE questions SET is_active = 0 WHERE id = ?', [id]);
    return this.findById(id);
  }

  static async delete(id) {
    return await db.run('DELETE FROM questions WHERE id = ?', [id]);
  }

  static async getResults(id) {
    const question = await this.findById(id);
    if (!question) return null;

    const responses = await db.all(
      'SELECT * FROM responses WHERE question_id = ?',
      [id]
    );

    // Process results based on question type
    const results = {
      question,
      totalResponses: responses.length,
      responses: responses,
      summary: this.processResults(question, responses)
    };

    return results;
  }

  static processResults(question, responses) {
    switch (question.type) {
      case 'multiple-choice':
        return this.processMultipleChoice(question, responses);
      case 'word-cloud':
        return this.processWordCloud(responses);
      case 'ranking':
        return this.processRanking(question, responses);
      case 'scale':
        return this.processScale(responses);
      case 'quiz':
        return this.processQuiz(question, responses);
      case 'open-ended':
        return this.processOpenEnded(responses);
      default:
        return { raw: responses };
    }
  }

  static processMultipleChoice(question, responses) {
    const counts = {};
    question.options.forEach(option => {
      counts[option.id] = { text: option.text, count: 0, percentage: 0 };
    });

    responses.forEach(response => {
      const answers = JSON.parse(response.answer);
      if (Array.isArray(answers)) {
        answers.forEach(answerId => {
          if (counts[answerId]) counts[answerId].count++;
        });
      } else if (counts[answers]) {
        counts[answers].count++;
      }
    });

    // Calculate percentages
    const total = responses.length;
    Object.keys(counts).forEach(key => {
      counts[key].percentage = total > 0 ? (counts[key].count / total * 100).toFixed(1) : 0;
    });

    return counts;
  }

  static processWordCloud(responses) {
    const wordCounts = {};
    responses.forEach(response => {
      const words = response.answer.toLowerCase().split(/\s+/);
      words.forEach(word => {
        word = word.replace(/[^\w]/g, '');
        if (word.length > 2) {
          wordCounts[word] = (wordCounts[word] || 0) + 1;
        }
      });
    });

    return Object.entries(wordCounts)
      .map(([word, count]) => ({ word, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 50);
  }

  static processRanking(question, responses) {
    const rankings = {};
    question.options.forEach(option => {
      rankings[option.id] = { text: option.text, scores: [], average: 0 };
    });

    responses.forEach(response => {
      const ranking = JSON.parse(response.answer);
      Object.entries(ranking).forEach(([optionId, rank]) => {
        if (rankings[optionId]) {
          rankings[optionId].scores.push(parseInt(rank));
        }
      });
    });

    // Calculate averages
    Object.keys(rankings).forEach(key => {
      const scores = rankings[key].scores;
      rankings[key].average = scores.length > 0 
        ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(2)
        : 0;
    });

    return rankings;
  }

  static processScale(responses) {
    const values = responses.map(r => parseFloat(r.answer)).filter(v => !isNaN(v));
    const average = values.length > 0 ? (values.reduce((a, b) => a + b, 0) / values.length).toFixed(2) : 0;
    
    return {
      average,
      count: values.length,
      distribution: this.getDistribution(values, 1, 10)
    };
  }

  static processQuiz(question, responses) {
    const correctAnswers = question.settings.correctAnswers || [];
    let correct = 0;
    let total = responses.length;

    responses.forEach(response => {
      const answer = JSON.parse(response.answer);
      const isCorrect = Array.isArray(correctAnswers) 
        ? correctAnswers.every(ca => answer.includes(ca))
        : answer === correctAnswers;
      if (isCorrect) correct++;
    });

    return {
      correct,
      total,
      percentage: total > 0 ? (correct / total * 100).toFixed(1) : 0
    };
  }

  static processOpenEnded(responses) {
    return {
      responses: responses.map(r => ({
        answer: r.answer,
        submitted_at: r.submitted_at
      })).sort((a, b) => new Date(b.submitted_at) - new Date(a.submitted_at))
    };
  }

  static getDistribution(values, min, max) {
    const buckets = {};
    for (let i = min; i <= max; i++) {
      buckets[i] = 0;
    }
    
    values.forEach(value => {
      const bucket = Math.round(value);
      if (bucket >= min && bucket <= max) {
        buckets[bucket]++;
      }
    });
    
    return buckets;
  }
}

module.exports = Question;
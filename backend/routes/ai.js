const router = require('express').Router();
const { getDb } = require('../db');
const auth = require('../middleware/auth');
const { chat } = require('../services/ai');

router.post('/chat', auth, async (req, res) => {
  const { messages, building_id, session_id } = req.body;
  if (!messages || !Array.isArray(messages)) return res.status(400).json({ error: 'messages required' });

  const db = getDb();
  try {
    const reply = await chat(db, messages, building_id);

    // Persist chat history
    if (session_id) {
      const lastUser = [...messages].reverse().find(m => m.role === 'user');
      if (lastUser) {
        db.prepare('INSERT INTO chat_history (session_id, role, content, building_id) VALUES (?,?,?,?)').run(session_id, 'user', lastUser.content, building_id || null);
      }
      db.prepare('INSERT INTO chat_history (session_id, role, content, building_id) VALUES (?,?,?,?)').run(session_id, 'assistant', reply, building_id || null);
    }

    res.json({ reply });
  } catch (e) {
    console.error('AI error:', e.message);
    res.status(500).json({ error: 'AI service error: ' + e.message });
  }
});

router.get('/history/:sessionId', auth, (req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM chat_history WHERE session_id=? ORDER BY created_at ASC').all(req.params.sessionId);
  res.json(rows);
});

module.exports = router;

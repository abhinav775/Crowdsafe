const router = require('express').Router();
const { getDb } = require('../db');
const auth = require('../middleware/auth');

router.get('/', auth, (req, res) => {
  const db = getDb();
  const { building_id } = req.query;
  const rows = building_id
    ? db.prepare('SELECT * FROM evacuee_configs WHERE building_id=? ORDER BY created_at DESC').all(building_id)
    : db.prepare('SELECT * FROM evacuee_configs ORDER BY created_at DESC').all();
  res.json(rows);
});

router.post('/', auth, (req, res) => {
  const db = getDb();
  const { building_id, name, total_count, familiar_pct, unfamiliar_pct, healthy_pct, sick_pct, disabled_pct } = req.body;
  const result = db.prepare(
    'INSERT INTO evacuee_configs (building_id, name, total_count, familiar_pct, unfamiliar_pct, healthy_pct, sick_pct, disabled_pct) VALUES (?,?,?,?,?,?,?,?)'
  ).run(building_id, name, total_count, familiar_pct ?? 60, unfamiliar_pct ?? 40, healthy_pct ?? 80, sick_pct ?? 10, disabled_pct ?? 10);
  res.json({ id: result.lastInsertRowid });
});

router.delete('/:id', auth, (req, res) => {
  const db = getDb();
  db.prepare('DELETE FROM evacuee_configs WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

module.exports = router;

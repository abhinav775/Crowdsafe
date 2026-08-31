const router = require('express').Router();
const { getDb } = require('../db');
const auth = require('../middleware/auth');

router.get('/', auth, (req, res) => {
  const db = getDb();
  const { building_id } = req.query;
  const query = building_id
    ? 'SELECT s.*, b.name as building_name FROM scenarios s JOIN buildings b ON s.building_id=b.id WHERE s.building_id=? ORDER BY s.created_at DESC'
    : 'SELECT s.*, b.name as building_name FROM scenarios s JOIN buildings b ON s.building_id=b.id ORDER BY s.created_at DESC';
  const rows = building_id ? db.prepare(query).all(building_id) : db.prepare(query).all();
  res.json(rows.map(r => ({
    ...r,
    hazard_locations: JSON.parse(r.hazard_locations),
    blocked_exits: JSON.parse(r.blocked_exits),
    parameters: JSON.parse(r.parameters)
  })));
});

router.get('/:id', auth, (req, res) => {
  const db = getDb();
  const r = db.prepare('SELECT s.*, b.name as building_name FROM scenarios s JOIN buildings b ON s.building_id=b.id WHERE s.id=?').get(req.params.id);
  if (!r) return res.status(404).json({ error: 'Not found' });
  res.json({ ...r, hazard_locations: JSON.parse(r.hazard_locations), blocked_exits: JSON.parse(r.blocked_exits), parameters: JSON.parse(r.parameters) });
});

router.post('/', auth, (req, res) => {
  const db = getDb();
  const { building_id, evacuee_config_id, name, hazard_type, hazard_locations, blocked_exits, parameters } = req.body;
  const result = db.prepare(
    'INSERT INTO scenarios (building_id, evacuee_config_id, name, hazard_type, hazard_locations, blocked_exits, parameters) VALUES (?,?,?,?,?,?,?)'
  ).run(building_id, evacuee_config_id || null, name, hazard_type || 'none',
    JSON.stringify(hazard_locations || []), JSON.stringify(blocked_exits || []), JSON.stringify(parameters || {}));
  res.json({ id: result.lastInsertRowid });
});

router.delete('/:id', auth, (req, res) => {
  const db = getDb();
  db.prepare('DELETE FROM scenarios WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

module.exports = router;

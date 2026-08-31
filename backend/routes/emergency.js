const router = require('express').Router();
const { getDb } = require('../db');
const auth = require('../middleware/auth');

// SSE clients
const clients = new Set();

router.get('/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();
  clients.add(res);
  req.on('close', () => clients.delete(res));
});

function broadcast(data) {
  const msg = `data: ${JSON.stringify(data)}\n\n`;
  for (const client of clients) client.write(msg);
}

router.get('/:buildingId', (req, res) => { // public endpoint
  const db = getDb();
  const row = db.prepare('SELECT * FROM emergency_status WHERE building_id=? ORDER BY updated_at DESC LIMIT 1').get(req.params.buildingId);
  if (!row) return res.json({ building_id: req.params.buildingId, is_active: 0, emergency_type: 'none', blocked_exits: [], safe_exits: [], hazard_zones: [], alert_message: '' });
  res.json(parseEmergency(row));
});

router.post('/:buildingId', auth, (req, res) => {
  const db = getDb();
  const { emergency_type, is_active, blocked_exits, safe_exits, hazard_zones, alert_message } = req.body;
  const existing = db.prepare('SELECT id FROM emergency_status WHERE building_id=?').get(req.params.buildingId);

  if (existing) {
    db.prepare(`UPDATE emergency_status SET emergency_type=?, is_active=?, blocked_exits=?, safe_exits=?, hazard_zones=?, alert_message=?, updated_at=CURRENT_TIMESTAMP WHERE building_id=?`)
      .run(emergency_type, is_active ? 1 : 0, JSON.stringify(blocked_exits || []), JSON.stringify(safe_exits || []), JSON.stringify(hazard_zones || []), alert_message || '', req.params.buildingId);
  } else {
    db.prepare(`INSERT INTO emergency_status (building_id, emergency_type, is_active, blocked_exits, safe_exits, hazard_zones, alert_message) VALUES (?,?,?,?,?,?,?)`)
      .run(req.params.buildingId, emergency_type, is_active ? 1 : 0, JSON.stringify(blocked_exits || []), JSON.stringify(safe_exits || []), JSON.stringify(hazard_zones || []), alert_message || '');
  }

  const updated = db.prepare('SELECT * FROM emergency_status WHERE building_id=? ORDER BY updated_at DESC LIMIT 1').get(req.params.buildingId);
  const parsed = parseEmergency(updated);
  broadcast({ type: 'emergency_update', data: parsed });
  res.json(parsed);
});

function parseEmergency(r) {
  return {
    ...r,
    blocked_exits: tryParse(r.blocked_exits, []),
    safe_exits: tryParse(r.safe_exits, []),
    hazard_zones: tryParse(r.hazard_zones, [])
  };
}
function tryParse(v, d) { try { return JSON.parse(v); } catch { return d; } }

module.exports = { router, broadcast };

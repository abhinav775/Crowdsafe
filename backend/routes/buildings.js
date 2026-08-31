const router = require('express').Router();
const { getDb } = require('../db');
const auth = require('../middleware/auth');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const uploadDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: uploadDir,
  filename: (req, file, cb) => cb(null, Date.now() + path.extname(file.originalname))
});
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 } });

router.get('/', auth, (req, res) => {
  const db = getDb();
  const buildings = db.prepare('SELECT * FROM buildings ORDER BY created_at DESC').all();
  res.json(buildings.map(b => ({ ...b, layout: JSON.parse(b.layout) })));
});

router.get('/:id/public', (req, res) => {
  const db = getDb();
  const b = db.prepare('SELECT id, name, description, layout FROM buildings WHERE id = ?').get(req.params.id);
  if (!b) return res.status(404).json({ error: 'Not found' });
  res.json({ ...b, layout: JSON.parse(b.layout) });
});

router.get('/:id', auth, (req, res) => {
  const db = getDb();
  const b = db.prepare('SELECT * FROM buildings WHERE id = ?').get(req.params.id);
  if (!b) return res.status(404).json({ error: 'Not found' });
  res.json({ ...b, layout: JSON.parse(b.layout) });
});

router.post('/', auth, upload.single('image'), (req, res) => {
  const db = getDb();
  const { name, description, layout } = req.body;
  const image_path = req.file ? `/uploads/${req.file.filename}` : null;
  const result = db.prepare(
    'INSERT INTO buildings (name, description, layout, image_path) VALUES (?, ?, ?, ?)'
  ).run(name, description || '', layout, image_path);
  res.json({ id: result.lastInsertRowid });
});

router.put('/:id', auth, upload.single('image'), (req, res) => {
  const db = getDb();
  const { name, description, layout } = req.body;
  const existing = db.prepare('SELECT * FROM buildings WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Not found' });
  const image_path = req.file ? `/uploads/${req.file.filename}` : existing.image_path;
  db.prepare('UPDATE buildings SET name=?, description=?, layout=?, image_path=? WHERE id=?')
    .run(name, description || '', layout, image_path, req.params.id);
  res.json({ success: true });
});

router.delete('/:id', auth, (req, res) => {
  const db = getDb();
  db.prepare('DELETE FROM buildings WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

module.exports = router;

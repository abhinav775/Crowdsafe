const router = require('express').Router();
const { getDb } = require('../db');
const auth = require('../middleware/auth');
const QRCode = require('qrcode');

router.get('/:buildingId', auth, async (req, res) => {
  const { buildingId } = req.params;
  const host = req.headers.host || 'localhost:3001';
  const protocol = req.headers['x-forwarded-proto'] || 'http';
  const url = `${protocol}://${host}/public/emergency.html?building=${buildingId}`;
  try {
    const qr = await QRCode.toDataURL(url, { width: 300, margin: 2 });
    res.json({ qr, url });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

module.exports = router;

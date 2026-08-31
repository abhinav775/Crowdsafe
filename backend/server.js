require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const { initDb } = require('./db');

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use(express.static(path.join(__dirname, '../frontend')));

async function start() {
  await initDb();
  console.log('Database initialized');

  app.use('/api/auth', require('./routes/auth'));
  app.use('/api/buildings', require('./routes/buildings'));
  app.use('/api/scenarios', require('./routes/scenarios'));
  app.use('/api/evacuees', require('./routes/evacuees'));
  app.use('/api/simulations', require('./routes/simulations'));
  app.use('/api/ai', require('./routes/ai'));
  app.use('/api/qr', require('./routes/qr'));

  const { router: emergencyRouter } = require('./routes/emergency');
  app.use('/api/emergency', emergencyRouter);

  app.get('/', (req, res) => res.sendFile(path.join(__dirname, '../frontend/index.html')));
  app.get('/app*', (req, res) => res.sendFile(path.join(__dirname, '../frontend/app.html')));
  app.get('/emergency*', (req, res) => res.sendFile(path.join(__dirname, '../frontend/emergency.html')));

  const PORT = process.env.PORT || 3001;
  app.listen(PORT, () => {
    console.log(`\n🛡️  CrowdSafe running on http://localhost:${PORT}`);
    console.log(`   Admin dashboard: http://localhost:${PORT}/app.html`);
    console.log(`   Login: admin / admin123`);
    console.log(`\n   Run 'node seed.js' to populate demo data\n`);
  });
}

start().catch(console.error);

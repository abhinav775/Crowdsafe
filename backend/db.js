const path = require('path');
const fs = require('fs');

const DB_PATH = path.join(__dirname, 'crowdsafe.db');

let db = null;

async function initDb() {
  if (db) return db;
  const initSqlJs = require('sql.js');
  const SQL = await initSqlJs();

  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  initSchema();
  persist();
  return db;
}

function persist() {
  if (!db) return;
  try {
    const data = db.export();
    fs.writeFileSync(DB_PATH, Buffer.from(data));
  } catch (e) {
    console.error('DB persist error:', e.message);
  }
}

setInterval(() => { if (db) persist(); }, 5000);

function initSchema() {
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'admin',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS buildings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT,
    layout TEXT NOT NULL,
    image_path TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS evacuee_configs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    building_id INTEGER,
    name TEXT NOT NULL,
    total_count INTEGER NOT NULL,
    familiar_pct REAL DEFAULT 60,
    unfamiliar_pct REAL DEFAULT 40,
    healthy_pct REAL DEFAULT 80,
    sick_pct REAL DEFAULT 10,
    disabled_pct REAL DEFAULT 10,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS scenarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    building_id INTEGER,
    evacuee_config_id INTEGER,
    name TEXT NOT NULL,
    hazard_type TEXT DEFAULT 'none',
    hazard_locations TEXT DEFAULT '[]',
    blocked_exits TEXT DEFAULT '[]',
    parameters TEXT DEFAULT '{}',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS simulation_results (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    scenario_id INTEGER,
    total_evacuation_time REAL,
    average_evacuation_time REAL,
    total_evacuated INTEGER,
    total_remaining INTEGER,
    total_affected INTEGER,
    exit_utilization TEXT,
    bottlenecks TEXT,
    crowd_density TEXT,
    evacuee_details TEXT,
    timeline TEXT,
    metrics TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS emergency_status (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    building_id INTEGER,
    emergency_type TEXT DEFAULT 'none',
    is_active INTEGER DEFAULT 0,
    blocked_exits TEXT DEFAULT '[]',
    safe_exits TEXT DEFAULT '[]',
    hazard_zones TEXT DEFAULT '[]',
    alert_message TEXT DEFAULT '',
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS chat_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    building_id INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // Seed admin
  const existing = sqlQueryOne('SELECT id FROM users WHERE username = ?', ['admin']);
  if (!existing) {
    const bcrypt = require('bcryptjs');
    const hash = bcrypt.hashSync('admin123', 10);
    sqlRun('INSERT INTO users (username, password, role) VALUES (?, ?, ?)', ['admin', hash, 'admin']);
    persist();
  }
}

function sqlQuery(sql, params = []) {
  const stmt = db.prepare(sql);
  const rows = [];
  if (params.length > 0) stmt.bind(params);
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

function sqlQueryOne(sql, params = []) {
  return sqlQuery(sql, params)[0] || null;
}

function sqlRun(sql, params = []) {
  db.run(sql, params);
  const result = sqlQueryOne('SELECT last_insert_rowid() as id', []);
  return { lastInsertRowid: result ? result.id : 0 };
}

function getDb() {
  if (!db) throw new Error('Database not initialized. Call initDb() first.');
  return {
    prepare: (sql) => ({
      get: (...args) => {
        const params = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
        return sqlQueryOne(sql, params);
      },
      all: (...args) => {
        const params = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
        return sqlQuery(sql, params);
      },
      run: (...args) => {
        const params = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
        return sqlRun(sql, params);
      },
    }),
    exec: (sql) => { db.run(sql); persist(); },
    run: (sql, params = []) => sqlRun(sql, params)
  };
}

module.exports = { initDb, getDb, persist };

const path = require('path');
const fs = require('fs');

const DB_PATH = path.join(__dirname, 'crowdsafe.db');

let db = null;
let SQL = null;

async function initDb() {
  if (db) return db;
  const initSqlJs = require('sql.js');
  SQL = await initSqlJs();

  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  // Enable WAL-like behavior (sql.js is in-memory, we persist manually)
  initSchema();
  persist();
  return db;
}

function persist() {
  if (!db) return;
  const data = db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

// Auto-persist every 5 seconds
setInterval(() => { if (db) persist(); }, 5000);

function initSchema() {
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'admin',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS buildings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT,
      layout TEXT NOT NULL,
      image_path TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS evacuee_configs (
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
    );
    CREATE TABLE IF NOT EXISTS scenarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      building_id INTEGER,
      evacuee_config_id INTEGER,
      name TEXT NOT NULL,
      hazard_type TEXT DEFAULT 'none',
      hazard_locations TEXT DEFAULT '[]',
      blocked_exits TEXT DEFAULT '[]',
      parameters TEXT DEFAULT '{}',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS simulation_results (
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
    );
    CREATE TABLE IF NOT EXISTS emergency_status (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      building_id INTEGER,
      emergency_type TEXT DEFAULT 'none',
      is_active INTEGER DEFAULT 0,
      blocked_exits TEXT DEFAULT '[]',
      safe_exits TEXT DEFAULT '[]',
      hazard_zones TEXT DEFAULT '[]',
      alert_message TEXT DEFAULT '',
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS chat_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT NOT NULL,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      building_id INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Seed admin user
  const existing = queryOne('SELECT id FROM users WHERE username = ?', ['admin']);
  if (!existing) {
    const bcrypt = require('bcryptjs');
    const hash = bcrypt.hashSync('admin123', 10);
    run('INSERT INTO users (username, password, role) VALUES (?, ?, ?)', ['admin', hash, 'admin']);
    persist();
  }
}

// Synchronous-style query helpers that mirror better-sqlite3 API
function query(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

function queryOne(sql, params = []) {
  const rows = query(sql, params);
  return rows[0] || null;
}

function run(sql, params = []) {
  db.run(sql, params);
  // Get last insert rowid
  const result = queryOne('SELECT last_insert_rowid() as id', []);
  persist();
  return { lastInsertRowid: result?.id || 0 };
}

// Returns a db-like object with prepare() that mirrors better-sqlite3
function getDb() {
  if (!db) throw new Error('Database not initialized. Call initDb() first.');
  return {
    prepare: (sql) => ({
      get: (...args) => queryOne(sql, args.flat()),
      all: (...args) => query(sql, args.flat()),
      run: (...args) => run(sql, args.flat()),
    }),
    exec: (sql) => { db.run(sql); persist(); },
    run: (sql, params) => run(sql, params)
  };
}

module.exports = { initDb, getDb, persist };

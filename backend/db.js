const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = path.join(__dirname, 'crowdsafe.db');
let db;

function getDb() {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    initSchema();
  }
  return db;
}

function initSchema() {
  db.exec(`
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
      building_id INTEGER REFERENCES buildings(id),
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
      building_id INTEGER REFERENCES buildings(id),
      evacuee_config_id INTEGER REFERENCES evacuee_configs(id),
      name TEXT NOT NULL,
      hazard_type TEXT DEFAULT 'none',
      hazard_locations TEXT DEFAULT '[]',
      blocked_exits TEXT DEFAULT '[]',
      parameters TEXT DEFAULT '{}',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS simulation_results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      scenario_id INTEGER REFERENCES scenarios(id),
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
      building_id INTEGER REFERENCES buildings(id),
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

  // Seed default admin
  const existing = db.prepare('SELECT id FROM users WHERE username = ?').get('admin');
  if (!existing) {
    const bcrypt = require('bcryptjs');
    const hash = bcrypt.hashSync('admin123', 10);
    db.prepare('INSERT INTO users (username, password, role) VALUES (?, ?, ?)').run('admin', hash, 'admin');
  }
}

module.exports = { getDb };

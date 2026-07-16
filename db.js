const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'data', 'photo-records.db');

let db = null;
let initialized = false;

async function initDb() {
  if (initialized) return db;
  const SQL = await initSqlJs();
  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  if (fs.existsSync(DB_PATH)) {
    const buf = fs.readFileSync(DB_PATH);
    db = new SQL.Database(buf);
  } else {
    db = new SQL.Database();
  }

  db.run('PRAGMA foreign_keys = ON');

  db.run(`CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL DEFAULT '新拍摄单',
    description TEXT DEFAULT '',
    requirements TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS submissions (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL,
    name TEXT NOT NULL DEFAULT '',
    phone TEXT DEFAULT '',
    wechat TEXT DEFAULT '',
    shoot_type TEXT DEFAULT '',
    shoot_date TEXT DEFAULT '',
    location TEXT DEFAULT '',
    costume TEXT DEFAULT '',
    makeup TEXT DEFAULT '',
    special_requests TEXT DEFAULT '',
    reference_photos TEXT DEFAULT '',
    other_info TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'submitted',
    submitted_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (order_id) REFERENCES orders(id)
  )`);

  saveDb();
  initialized = true;
  return db;
}

function saveDb() {
  if (db) {
    const data = db.export();
    fs.writeFileSync(DB_PATH, Buffer.from(data));
  }
}

function run(sql, params = []) {
  try {
    db.run(sql, params);
    saveDb();
  } catch(e) {
    console.error('[DB run error]', sql, e.stack || e);
    throw e;
  }
}

function get(sql, params = []) {
  try {
    const stmt = db.prepare(sql);
    if (params.length > 0) stmt.bind(params);
    let result = null;
    if (stmt.step()) result = stmt.getAsObject();
    stmt.free();
    return result;
  } catch(e) {
    console.error('[DB get error]', sql, e.stack || e);
    throw e;
  }
}

function all(sql, params = []) {
  try {
    const stmt = db.prepare(sql);
    if (params.length > 0) stmt.bind(params);
    const results = [];
    while (stmt.step()) results.push(stmt.getAsObject());
    stmt.free();
    return results;
  } catch(e) {
    console.error('[DB all error]', sql, e.stack || e);
    throw e;
  }
}

module.exports = { initDb, run, get, all, saveDb };

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const DATA_DIR = path.join(__dirname, 'data');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const SQLITE_PATH = path.join(DATA_DIR, 'rapidcare.db');

const DATABASE_URL = (process.env.DATABASE_URL || '').trim();
const ENGINE = DATABASE_URL ? 'postgresql' : 'sqlite';

/**
 * Translates portable SQLite-style parameterized SQL (? placeholders, INSERT OR IGNORE)
 * into PostgreSQL-compatible SQL ($1, $2..., ON CONFLICT DO NOTHING).
 */
function translateSqlForPg(sql) {
  let out = String(sql);

  // Convert INSERT OR IGNORE INTO ... -> INSERT INTO ... ON CONFLICT DO NOTHING
  const hadInsertOrIgnore = /\bINSERT\s+OR\s+IGNORE\s+INTO\b/i.test(out);
  if (hadInsertOrIgnore) {
    out = out.replace(/\bINSERT\s+OR\s+IGNORE\s+INTO\b/i, 'INSERT INTO');
  }

  // Replace ? placeholders outside single-quoted literals with $1, $2, ...
  let idx = 0;
  let inSingleQuote = false;
  let translated = '';
  for (let i = 0; i < out.length; i++) {
    const ch = out[i];
    if (ch === "'") {
      if (inSingleQuote && out[i + 1] === "'") {
        translated += "''";
        i++;
        continue;
      }
      inSingleQuote = !inSingleQuote;
      translated += ch;
    } else if (ch === '?' && !inSingleQuote) {
      idx++;
      translated += `$${idx}`;
    } else {
      translated += ch;
    }
  }

  if (hadInsertOrIgnore && !/\bON\s+CONFLICT\b/i.test(translated)) {
    translated = translated.replace(/;\s*$/, '') + ' ON CONFLICT DO NOTHING';
  }
  return translated;
}

let sqliteDb = null;
let pgPool = null;

function initConnection() {
  if (ENGINE === 'postgresql') {
    let Pool;
    try {
      ({ Pool } = require('pg'));
    } catch (err) {
      throw new Error(
        'DATABASE_URL is set for PostgreSQL, but the "pg" package is not installed. Run "npm install pg" (automatically installed in Docker).'
      );
    }
    const useSsl = !/localhost|127\.0\.0\.1/i.test(DATABASE_URL) || /sslmode=require/i.test(DATABASE_URL);
    pgPool = new Pool({
      connectionString: DATABASE_URL,
      ssl: useSsl ? { rejectUnauthorized: false } : false,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 15000
    });
    return;
  }

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const { DatabaseSync } = require('node:sqlite');
  sqliteDb = new DatabaseSync(SQLITE_PATH);
  sqliteDb.exec('PRAGMA journal_mode = WAL;');
  sqliteDb.exec('PRAGMA foreign_keys = ON;');
}

initConnection();

const db = {
  engine: ENGINE,
  sqlitePath: SQLITE_PATH,
  dataDir: DATA_DIR,
  backupDir: BACKUP_DIR,

  async exec(sql) {
    if (ENGINE === 'postgresql') {
      await pgPool.query(sql);
      return;
    }
    sqliteDb.exec(sql);
  },

  async all(sql, params = []) {
    if (ENGINE === 'postgresql') {
      const pgSql = translateSqlForPg(sql);
      const res = await pgPool.query(pgSql, params);
      return res.rows;
    }
    return sqliteDb.prepare(sql).all(...params);
  },

  async get(sql, params = []) {
    if (ENGINE === 'postgresql') {
      const pgSql = translateSqlForPg(sql);
      const res = await pgPool.query(pgSql, params);
      return res.rows[0] || undefined;
    }
    return sqliteDb.prepare(sql).get(...params);
  },

  async run(sql, params = []) {
    if (ENGINE === 'postgresql') {
      const pgSql = translateSqlForPg(sql);
      const res = await pgPool.query(pgSql, params);
      return { changes: res.rowCount || 0 };
    }
    const info = sqliteDb.prepare(sql).run(...params);
    return { changes: info.changes || 0 };
  },

  async count(tableName, whereClause = '', params = []) {
    const sql = whereClause
      ? `SELECT COUNT(*) AS c FROM ${tableName} WHERE ${whereClause}`
      : `SELECT COUNT(*) AS c FROM ${tableName}`;
    const row = await this.get(sql, params);
    return Number(row?.c || 0);
  },

  async getTableColumns(tableName) {
    if (ENGINE === 'postgresql') {
      const rows = await this.all(
        `SELECT column_name AS name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = ?`,
        [tableName]
      );
      return rows.map((r) => r.name);
    }
    const rows = sqliteDb.prepare(`PRAGMA table_info(${tableName})`).all();
    return rows.map((r) => r.name);
  },

  getStorageInfo() {
    if (ENGINE === 'postgresql') {
      let host = 'cloud-postgres';
      try {
        const u = new URL(DATABASE_URL);
        host = u.hostname;
      } catch { /* ignore */ }
      const provider = /supabase/i.test(host)
        ? 'Supabase PostgreSQL (Free → Pro Ready)'
        : /neon/i.test(host)
          ? 'Neon PostgreSQL (Free → Pro Ready)'
          : /render/i.test(host)
            ? 'Render Managed PostgreSQL'
            : 'Cloud PostgreSQL';
      return {
        engine: 'postgresql',
        provider,
        persistentCloud: true,
        host,
        fileSizeBytes: null
      };
    }
    const size = fs.existsSync(SQLITE_PATH) ? fs.statSync(SQLITE_PATH).size : 0;
    return {
      engine: 'sqlite',
      provider: 'Local SQLite WAL (Ready for Free Cloud PostgreSQL via DATABASE_URL)',
      persistentCloud: false,
      host: 'local-disk (data/rapidcare.db)',
      fileSizeBytes: size
    };
  },

  async createLocalSnapshot(exportPayload) {
    if (!fs.existsSync(BACKUP_DIR)) {
      fs.mkdirSync(BACKUP_DIR, { recursive: true });
    }
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const jsonFile = path.join(BACKUP_DIR, `sehatsetu-backup-${stamp}.json`);
    fs.writeFileSync(jsonFile, JSON.stringify(exportPayload, null, 2), 'utf8');
    let sqliteCopy = null;
    if (ENGINE === 'sqlite' && fs.existsSync(SQLITE_PATH)) {
      sqliteCopy = path.join(BACKUP_DIR, `rapidcare-${stamp}.db`);
      fs.copyFileSync(SQLITE_PATH, sqliteCopy);
    }
    return { jsonFile, sqliteCopy, createdAt: new Date().toISOString() };
  }
};

module.exports = { db, translateSqlForPg };

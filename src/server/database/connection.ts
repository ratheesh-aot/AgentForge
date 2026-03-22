import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { config } from '../config';
import { createLogger } from '../infrastructure/logger';

const log = createLogger('database');

let _db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (!_db) {
    throw new Error('Database not initialized. Call initDb() first.');
  }
  return _db;
}

export function initDb(): Database.Database {
  const dbPath = path.resolve(process.cwd(), config.database.path);
  const dbDir = path.dirname(dbPath);

  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  log.info({ path: dbPath }, 'Opening database');
  _db = new Database(dbPath);

  // Enable WAL mode for crash safety
  _db.pragma('journal_mode=WAL');
  _db.pragma('foreign_keys=ON');
  _db.pragma('synchronous=NORMAL');

  runMigrations(_db);
  return _db;
}

function runMigrations(db: Database.Database): void {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const seedPath = path.join(__dirname, 'seed.sql');

  if (fs.existsSync(schemaPath)) {
    const schema = fs.readFileSync(schemaPath, 'utf-8');
    db.exec(schema);
    log.info('Schema applied');
  }

  if (fs.existsSync(seedPath)) {
    const seed = fs.readFileSync(seedPath, 'utf-8');
    db.exec(seed);
    log.info('Seed data applied');
  }
}

export function closeDb(): void {
  if (_db) {
    _db.close();
    _db = null;
    log.info('Database closed');
  }
}

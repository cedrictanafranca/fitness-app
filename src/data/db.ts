/**
 * SQLite connection + migrations. Every aggregate is stored as a JSON document with a few
 * indexed columns, which keeps the repositories small and the schema flexible for the MVP.
 */

import * as SQLite from 'expo-sqlite';

import type { WeightRecord } from '../core/types';
import { notify, type Table } from './events';

const DB_NAME = 'fitness.db';

const ALL_TABLES: Table[] = [
  'activity_records',
  'weight_records',
  'calibrations',
  'meals',
  'recipe_batches',
  'recipes',
  'foods',
  'profile',
];

const migrations: string[] = [
  // v1
  `
  CREATE TABLE IF NOT EXISTS profile (id TEXT PRIMARY KEY, json TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS foods (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, saved INTEGER NOT NULL DEFAULT 0,
    source_ref TEXT, json TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_foods_name ON foods(name COLLATE NOCASE);
  CREATE UNIQUE INDEX IF NOT EXISTS idx_foods_source_ref ON foods(source_ref) WHERE source_ref IS NOT NULL;
  CREATE TABLE IF NOT EXISTS recipes (id TEXT PRIMARY KEY, name TEXT NOT NULL, json TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS recipe_batches (
    id TEXT PRIMARY KEY, recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL, json TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_batches_recipe ON recipe_batches(recipe_id);
  CREATE TABLE IF NOT EXISTS meals (
    id TEXT PRIMARY KEY, date TEXT NOT NULL, timestamp TEXT NOT NULL, json TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_meals_date ON meals(date);
  CREATE TABLE IF NOT EXISTS calibrations (id TEXT PRIMARY KEY, name TEXT NOT NULL, json TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS weight_records (id TEXT PRIMARY KEY, date TEXT NOT NULL UNIQUE, json TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS activity_records (
    id TEXT PRIMARY KEY, date TEXT NOT NULL, external_id TEXT UNIQUE, json TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_activity_date ON activity_records(date);
  `,
  // v2: activity records are ordered within a day
  `ALTER TABLE activity_records ADD COLUMN timestamp TEXT NOT NULL DEFAULT '';`,
];

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) dbPromise = open();
  return dbPromise;
}

async function open(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync(DB_NAME);
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;
  for (; version < migrations.length; version++) {
    await db.execAsync(migrations[version]);
    await db.execAsync(`PRAGMA user_version = ${version + 1}`);
  }
  return db;
}

/** Test/dev helper: drop everything. */
export async function resetDatabase(): Promise<void> {
  const db = await getDb();
  await db.execAsync(`
    DELETE FROM activity_records; DELETE FROM weight_records; DELETE FROM calibrations;
    DELETE FROM meals; DELETE FROM recipe_batches; DELETE FROM recipes; DELETE FROM foods;
    DELETE FROM profile;
  `);
  for (const t of ALL_TABLES) notify(t);
}

export async function listMealDates() {
  const db = await getDb();
  return (await db.getAllAsync<{date:string}>('SELECT DISTINCT date FROM meals')).map(row=>row.date);
}

export async function saveDailyWeight(record: WeightRecord): Promise<WeightRecord> {
  const db = await getDb();
  const saved = await db.getFirstAsync<{ id: string }>(
    `INSERT INTO weight_records (id, date, json) VALUES (?, ?, ?)
     ON CONFLICT(date) DO UPDATE SET json = json_set(excluded.json, '$.id', weight_records.id)
     RETURNING id`,
    record.id, record.date, JSON.stringify(record),
  );
  if (!saved) throw new Error('Could not save this weight.');
  notify('weight_records');
  return { ...record, id: saved.id };
}

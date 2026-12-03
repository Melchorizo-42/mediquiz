import { AsyncLocalStorage } from "node:async_hooks";
import { mkdirSync } from "node:fs";
import pg from "pg";
import type { PGlite } from "@electric-sql/pglite";
import { config } from "./config.js";

const { Pool, types } = pg;
types.setTypeParser(20, (value: string) => Number(value));

export interface QueryResult<T = Record<string, unknown>> {
  rows: T[];
  rowCount: number;
}

interface Executor {
  query(sql: string, params?: unknown[]): Promise<QueryResult>;
}

const transactionContext = new AsyncLocalStorage<Executor>();
const pgliteTransactionContext = new AsyncLocalStorage<boolean>();

let pool: pg.Pool | null = null;
let pglite: PGlite | null = null;
let rootPromise: Promise<Executor> | null = null;
let initPromise: Promise<void> | null = null;

function pgExecutor(target: pg.Pool | pg.PoolClient): Executor {
  return {
    async query(sql: string, params: unknown[] = []): Promise<QueryResult> {
      const result = await target.query(toPostgresPlaceholders(sql), params);
      return { rows: result.rows as Record<string, unknown>[], rowCount: result.rowCount ?? result.rows.length };
    },
  };
}

function pgliteExecutor(target: PGlite, transaction = false): Executor {
  return {
    async query(sql: string, params: unknown[] = []): Promise<QueryResult> {
      if (!transaction && !pgliteTransactionContext.getStore()) {
        return pgliteQueue(async () => {
          const result = await target.query(toPostgresPlaceholders(sql), params);
          return { rows: result.rows as Record<string, unknown>[], rowCount: result.rowCount ?? result.affectedRows ?? result.rows.length };
        });
      }
      const result = await target.query(toPostgresPlaceholders(sql), params);
      return { rows: result.rows as Record<string, unknown>[], rowCount: result.rowCount ?? result.affectedRows ?? result.rows.length };
    },
  };
}

let pgliteTail: Promise<unknown> = Promise.resolve();
function pgliteQueue<T>(fn: () => Promise<T>): Promise<T> {
  const run = pgliteTail.then(fn, fn);
  pgliteTail = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function root(): Promise<Executor> {
  if (rootPromise) return rootPromise;
  rootPromise = (async () => {
    if (config.databaseUrl) {
      pool = new Pool({
        connectionString: config.databaseUrl,
        max: 10,
        ssl: config.databaseUrl.includes("sslmode=disable") ? false : { rejectUnauthorized: false },
      });
      pool.on("error", (error) => console.error("[mediquiz] PostgreSQL pool error", error.message));
      return pgExecutor(pool);
    }
    mkdirSync(config.pglitePath, { recursive: true });
    const { PGlite } = await import("@electric-sql/pglite");
    pglite = new PGlite(config.pglitePath);
    await pglite.waitReady;
    if (config.env === "production") {
      console.warn("[mediquiz] DATABASE_URL no está configurada en producción. PGlite es efímero en un contenedor; configura Neon para conservar datos.");
    } else {
      console.log("[mediquiz] DATABASE_URL no definido: usando PostgreSQL embebido PGlite para desarrollo local.");
    }
    return pgliteExecutor(pglite);
  })();
  return rootPromise;
}

async function currentExecutor(): Promise<Executor> {
  return transactionContext.getStore() ?? root();
}

export function toPostgresPlaceholders(sql: string): string {
  let out = "";
  let index = 0;
  let single = false;
  let double = false;
  for (let i = 0; i < sql.length; i++) {
    const char = sql[i];
    if (char === "'" && !double) {
      if (single && sql[i + 1] === "'") {
        out += "''";
        i++;
        continue;
      }
      single = !single;
      out += char;
      continue;
    }
    if (char === '"' && !single) {
      double = !double;
      out += char;
      continue;
    }
    if (char === "?" && !single && !double) {
      index++;
      out += `$${index}`;
      continue;
    }
    out += char;
  }
  return out;
}

type Param = string | number | boolean | bigint | null | undefined;

export async function initDb(): Promise<void> {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    const db = await root();
    if (pglite) {
      await pglite.exec(SCHEMA);
      await pglite.exec("ALTER TABLE medications ADD COLUMN IF NOT EXISTS nota_datos TEXT NOT NULL DEFAULT ''");
    } else {
      await db.query(SCHEMA);
      await db.query("ALTER TABLE medications ADD COLUMN IF NOT EXISTS nota_datos TEXT NOT NULL DEFAULT ''");
    }
  })();
  return initPromise;
}

export async function all<T>(sql: string, ...params: Param[]): Promise<T[]> {
  const db = await currentExecutor();
  const result = await db.query(sql, params);
  return result.rows as T[];
}

export async function one<T>(sql: string, ...params: Param[]): Promise<T | undefined> {
  const db = await currentExecutor();
  const result = await db.query(sql, params);
  return result.rows[0] as T | undefined;
}

export async function run(
  sql: string,
  ...params: Param[]
): Promise<{ changes: number; lastInsertRowid: number; rows: Record<string, unknown>[] }> {
  const db = await currentExecutor();
  const result = await db.query(sql, params);
  return {
    changes: result.rowCount,
    lastInsertRowid: Number(result.rows[0]?.id ?? 0),
    rows: result.rows,
  };
}

export async function transaction<T>(fn: () => Promise<T>): Promise<T> {
  const db = await root();
  if (pglite) {
    return pgliteQueue(() =>
      pglite!.transaction(async (tx) => {
        const executor = pgliteExecutor(tx as unknown as PGlite, true);
        return pgliteTransactionContext.run(true, () => transactionContext.run(executor, fn));
      }),
    );
  }
  const client = await (pool as pg.Pool).connect();
  try {
    await client.query("BEGIN");
    const result = await transactionContext.run(pgExecutor(client), fn);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function closeDb(): Promise<void> {
  if (pglite) {
    await pglite.close();
    pglite = null;
  }
  if (pool) {
    await pool.end();
    pool = null;
  }
  rootPromise = null;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
  xp INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS invites (
  code TEXT PRIMARY KEY,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  note TEXT NOT NULL DEFAULT '',
  max_uses INTEGER NOT NULL DEFAULT 1,
  uses INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT,
  revoked INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS medications (
  id SERIAL PRIMARY KEY,
  clave TEXT NOT NULL UNIQUE,
  nombre TEXT NOT NULL,
  concentracion TEXT NOT NULL DEFAULT '',
  presentacion TEXT NOT NULL DEFAULT '',
  cantidad TEXT NOT NULL DEFAULT '',
  presentacion_original TEXT NOT NULL DEFAULT '',
  fuente TEXT NOT NULL DEFAULT '',
  fuente_url TEXT NOT NULL DEFAULT '',
  verificado INTEGER NOT NULL DEFAULT 0,
  nota_datos TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_medications_nombre ON medications(nombre);

CREATE TABLE IF NOT EXISTS card_states (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  medication_id INTEGER NOT NULL REFERENCES medications(id) ON DELETE CASCADE,
  ease DOUBLE PRECISION NOT NULL DEFAULT 2.5,
  interval_days DOUBLE PRECISION NOT NULL DEFAULT 0,
  reps INTEGER NOT NULL DEFAULT 0,
  lapses INTEGER NOT NULL DEFAULT 0,
  due_at TEXT NOT NULL,
  last_grade INTEGER,
  last_reviewed_at TEXT,
  first_seen_at TEXT NOT NULL,
  PRIMARY KEY (user_id, medication_id)
);
CREATE INDEX IF NOT EXISTS idx_cards_due ON card_states(user_id, due_at);

CREATE TABLE IF NOT EXISTS attempts (
  id BIGSERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  medication_id INTEGER NOT NULL REFERENCES medications(id) ON DELETE CASCADE,
  mode TEXT NOT NULL,
  question_type TEXT NOT NULL DEFAULT '',
  correct INTEGER NOT NULL,
  response_ms INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  day TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_attempts_user ON attempts(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_attempts_med ON attempts(user_id, medication_id);

CREATE TABLE IF NOT EXISTS daily_activity (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  seconds INTEGER NOT NULL DEFAULT 0,
  reviews INTEGER NOT NULL DEFAULT 0,
  correct INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  xp INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day)
);

CREATE TABLE IF NOT EXISTS quiz_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mode TEXT NOT NULL,
  payload TEXT NOT NULL,
  answers TEXT NOT NULL DEFAULT '{}',
  score INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  xp INTEGER NOT NULL DEFAULT 0,
  completed_at TEXT,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_quiz_user ON quiz_sessions(user_id, mode, created_at);

CREATE TABLE IF NOT EXISTS daily_results (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  session_id TEXT,
  score INTEGER NOT NULL,
  total INTEGER NOT NULL,
  xp INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, day)
);

CREATE TABLE IF NOT EXISTS user_badges (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  badge_id TEXT NOT NULL,
  earned_at TEXT NOT NULL,
  PRIMARY KEY (user_id, badge_id)
);

CREATE TABLE IF NOT EXISTS imports (
  id SERIAL PRIMARY KEY,
  user_id TEXT NOT NULL,
  filename TEXT NOT NULL,
  kind TEXT NOT NULL,
  total INTEGER NOT NULL,
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  skipped INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS game_results (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game TEXT NOT NULL,
  score INTEGER NOT NULL,
  total INTEGER NOT NULL,
  seconds INTEGER NOT NULL DEFAULT 0,
  xp INTEGER NOT NULL DEFAULT 0,
  completed_at TEXT NOT NULL,
  day TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_game_results_user ON game_results(user_id, game, completed_at);
`;

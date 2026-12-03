/**
 * Migra la base SQLite anterior a PostgreSQL (Neon o PGlite local).
 *
 * Uso:
 *   DATABASE_URL=postgresql://... pnpm migrate:sqlite
 *   PGLITE_PATH=data/pglite pnpm migrate:sqlite
 *
 * No borra datos del destino: usa ON CONFLICT DO NOTHING. Está pensado para
 * ejecutarse una vez sobre una base PostgreSQL vacía o parcial.
 */
import { DatabaseSync } from "node:sqlite";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "../server/config.js";
import { closeDb, initDb, one, run, transaction } from "../server/db.js";

const sourcePath = resolve(process.argv[2] ?? config.dbPath);
if (!existsSync(sourcePath)) {
  console.error(`No existe la base SQLite: ${sourcePath}`);
  process.exit(1);
}

const sqlite = new DatabaseSync(sourcePath, { readOnly: true });

function columns(table: string): string[] {
  return (sqlite.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>).map((row) => row.name);
}

function select(table: string, wanted: string[]): Array<Record<string, unknown>> {
  const available = new Set(columns(table));
  const selected = wanted.filter((column) => available.has(column));
  return sqlite.prepare(`SELECT ${selected.map((column) => `"${column}"`).join(", ")} FROM "${table}"`).all() as Array<
    Record<string, unknown>
  >;
}

function tableExists(table: string): boolean {
  return Boolean(
    sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?").get(table),
  );
}

async function copyTable(table: string, wanted: string[]): Promise<number> {
  if (!tableExists(table)) return 0;
  const rows = select(table, wanted);
  if (!rows.length) return 0;
  let copied = 0;
  for (const row of rows) {
    const values = wanted.map((column) => {
      const value = row[column];
      if (value === null || value === undefined) return column === "nota_datos" ? "" : null;
      if (typeof value === "string" || typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") {
        return value;
      }
      return String(value);
    });
    const placeholders = wanted.map(() => "?").join(", ");
    const result = await run(
      `INSERT INTO ${table} (${wanted.map((column) => `"${column}"`).join(", ")})
       VALUES (${placeholders})
       ON CONFLICT DO NOTHING`,
      ...values,
    );
    copied += result.changes;
  }
  return copied;
}

async function resetSequences(): Promise<void> {
  for (const table of ["medications", "attempts", "imports"]) {
    const max = (await one<{ m: number | null }>(`SELECT MAX(id) AS m FROM ${table}`))?.m ?? 0;
    await run(
      `SELECT setval('${table}_id_seq', ?, ?)`,
      Math.max(1, max),
      max > 0,
    );
  }
}

async function main(): Promise<void> {
  await initDb();
  const counts: Record<string, number> = {};
  await transaction(async () => {
    counts.users = await copyTable("users", ["id", "email", "name", "password_hash", "role", "xp", "created_at"]);
    counts.sessions = await copyTable("sessions", ["id", "user_id", "token_hash", "created_at", "expires_at"]);
    counts.invites = await copyTable("invites", ["code", "created_by", "note", "max_uses", "uses", "expires_at", "revoked", "created_at"]);
    counts.medications = await copyTable("medications", [
      "id", "clave", "nombre", "concentracion", "presentacion", "cantidad", "presentacion_original",
      "fuente", "fuente_url", "verificado", "nota_datos", "created_at", "updated_at",
    ]);
    counts.card_states = await copyTable("card_states", [
      "user_id", "medication_id", "ease", "interval_days", "reps", "lapses", "due_at", "last_grade",
      "last_reviewed_at", "first_seen_at",
    ]);
    counts.attempts = await copyTable("attempts", [
      "id", "user_id", "medication_id", "mode", "question_type", "correct", "response_ms", "created_at", "day",
    ]);
    counts.daily_activity = await copyTable("daily_activity", ["user_id", "day", "seconds", "reviews", "correct", "total", "xp"]);
    counts.quiz_sessions = await copyTable("quiz_sessions", [
      "id", "user_id", "mode", "payload", "answers", "score", "total", "xp", "completed_at", "created_at", "expires_at",
    ]);
    counts.daily_results = await copyTable("daily_results", ["user_id", "day", "session_id", "score", "total", "xp", "created_at"]);
    counts.user_badges = await copyTable("user_badges", ["user_id", "badge_id", "earned_at"]);
    counts.imports = await copyTable("imports", ["id", "user_id", "filename", "kind", "total", "created", "updated", "skipped", "created_at"]);
    counts.game_results = await copyTable("game_results", ["id", "user_id", "game", "score", "total", "seconds", "xp", "completed_at", "day"]);
    await resetSequences();
  });
  console.log("Migración SQLite → PostgreSQL completada.");
  console.log(`Origen: ${sourcePath}`);
  console.log(`Destino: ${config.databaseUrl ? "DATABASE_URL" : config.pglitePath}`);
  console.table(counts);
}

main()
  .catch((error) => {
    console.error("La migración falló:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    sqlite.close();
    await closeDb();
  });

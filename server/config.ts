import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

function loadLocalEnv(): void {
  const path = resolve(process.cwd(), ".env");
  if (!existsSync(path)) return;
  const text = readFileSync(path, "utf8");
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq < 0) continue;
    const key = line.slice(0, eq).trim();
    if (!key || process.env[key] !== undefined) continue;
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

loadLocalEnv();

function int(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

const appUrl = process.env.APP_URL?.replace(/\/$/, "") || "http://127.0.0.1:8787";

export const config = {
  env: process.env.NODE_ENV ?? "development",
  port: int(process.env.PORT, 8787),
  host: process.env.HOST || "127.0.0.1",
  appUrl,
  databaseUrl: process.env.DATABASE_URL || "",
  pglitePath: resolve(process.cwd(), process.env.PGLITE_PATH || "data/pglite"),
  dbPath: resolve(process.cwd(), process.env.DB_PATH || "data/mediquiz.db"),
  sessionDays: int(process.env.SESSION_DAYS, 30),
  cookieSecure:
    process.env.COOKIE_SECURE === "true" || (process.env.NODE_ENV === "production" && appUrl.startsWith("https://")),
  adminEmail: (process.env.ADMIN_EMAIL || "admin@mediquiz.mx").toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD || "",
  adminName: process.env.ADMIN_NAME || "Administrador MEDIQUIZ",
  timeZone: "America/Mexico_City",
} as const;

export const SESSION_COOKIE = "mq_session";

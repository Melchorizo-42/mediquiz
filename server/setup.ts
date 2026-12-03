import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";

const envPath = resolve(process.cwd(), ".env");

function randomPassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const bytes = randomBytes(16);
  let password = "";
  for (let i = 0; i < 14; i++) password += alphabet[bytes[i] % alphabet.length];
  return `${password}!`;
}

let createdEnv = false;
let generatedPassword = "";
if (!existsSync(envPath)) {
  generatedPassword = process.env.ADMIN_PASSWORD || randomPassword();
  const content = `# MEDIQUIZ - configuracion local
PORT=8787
HOST=127.0.0.1
APP_URL=http://127.0.0.1:8787
# Para Neon: pega la cadena de conexión y descomenta.
# DATABASE_URL=postgresql://usuario:password@ep-xxxx.us-east-2.aws.neon.tech/neondb?sslmode=require
# Sin DATABASE_URL, la app usa PostgreSQL embebido (PGlite) en desarrollo local.
PGLITE_PATH=data/pglite
# Ruta del SQLite anterior, solo para el migrador.
DB_PATH=data/mediquiz.db
COOKIE_SECURE=false
TRUST_PROXY=false

ADMIN_NAME=Administrador MEDIQUIZ
ADMIN_EMAIL=admin@mediquiz.mx
ADMIN_PASSWORD=${generatedPassword}
`;
  writeFileSync(envPath, content, "utf8");
  createdEnv = true;
} else {
  const text = readFileSync(envPath, "utf8");
  if (!/^ADMIN_PASSWORD=.+/m.test(text)) {
    generatedPassword = process.env.ADMIN_PASSWORD || randomPassword();
    const next = /^ADMIN_PASSWORD=.*$/m.test(text)
      ? text.replace(/^ADMIN_PASSWORD=.*$/m, `ADMIN_PASSWORD=${generatedPassword}`)
      : `${text.trimEnd()}\nADMIN_PASSWORD=${generatedPassword}\n`;
    writeFileSync(envPath, next, "utf8");
  }
}

// Cargar la configuración después de asegurar que .env existe.
const { config } = await import("./config.js");
const { initDb, one } = await import("./db.js");
const { seedCatalog, ensureAdmin, ensureInitialInvite } = await import("./seed.js");
const { findUserByEmail } = await import("./auth.js");

await initDb();
const seeded = await seedCatalog();
const adminResult = await ensureAdmin();
const admin = adminResult.user ?? (await findUserByEmail(config.adminEmail));
const invite = await ensureInitialInvite(admin?.id);

const totalUsers = (await one<{ n: number }>("SELECT COUNT(*) AS n FROM users"))?.n ?? 0;
const databaseLabel = config.databaseUrl ? "PostgreSQL remoto (DATABASE_URL)" : `PostgreSQL embebido PGlite (${config.pglitePath})`;
const lines = [
  "",
  "  MEDIQUIZ · instalación",
  "  ─────────────────────────────────────────────",
  `  Catálogo: ${seeded.total} claves (${seeded.inserted} nuevas en esta ejecución)`,
  `  Base de datos: ${databaseLabel}`,
  `  Usuarios: ${totalUsers}`,
  "",
  "  Acceso administrador",
  `  Correo: ${config.adminEmail}`,
  `  Contraseña: ${adminResult.created ? config.adminPassword : "(la cuenta ya existía; usa tu contraseña actual)"}`,
  "",
  invite.created
    ? `  Invitación inicial (25 usos, 30 días): ${invite.code}`
    : "  Invitación inicial: ya existía una; gestiona las invitaciones desde Administración.",
  "",
  "  Siguiente paso:  npm run dev",
  `  Abre:            ${config.appUrl}`,
  "  ─────────────────────────────────────────────",
  "",
].join("\n");
console.log(lines);
if (createdEnv) console.log("  Se creó .env con una contraseña aleatoria. No lo compartas ni lo subas a git.");

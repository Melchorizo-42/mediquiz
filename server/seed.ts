import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { one, run, transaction } from "./db.js";
import { config } from "./config.js";
import { createUser, findUserByEmail, hashPassword, type UserRow } from "./auth.js";
import { nowIso } from "./time.js";

interface SeedRow {
  clave: string;
  nombre: string;
  concentracion: string;
  presentacion: string;
  cantidad: string;
  presentacionOriginal: string;
  fuente?: string;
  fuenteUrl?: string;
  verificado?: boolean;
  notaDatos?: string;
}

export async function seedCatalog(): Promise<{ inserted: number; total: number }> {
  const verifiedPath = resolve(process.cwd(), "data/catalogo-verificado.json");
  const initialPath = resolve(process.cwd(), "data/catalogo-inicial.json");
  const path = existsSync(verifiedPath) ? verifiedPath : initialPath;
  const rows = JSON.parse(readFileSync(path, "utf8")) as SeedRow[];
  const now = nowIso();
  let inserted = 0;
  await transaction(async () => {
    for (const row of rows) {
      const result = await run(
        `INSERT INTO medications
           (clave, nombre, concentracion, presentacion, cantidad, presentacion_original, fuente, fuente_url, verificado, nota_datos, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (clave) DO NOTHING`,
        row.clave,
        row.nombre,
        row.concentracion,
        row.presentacion,
        row.cantidad,
        row.presentacionOriginal,
        row.fuente ?? "CLAVES DE COMERCIALIZADORA ASERCA (documento proporcionado)",
        row.fuenteUrl ?? "",
        row.verificado ? 1 : 0,
        row.notaDatos ?? "",
        now,
        now,
      );
      if (result.changes > 0) inserted++;
    }
  });
  const total = (await one<{ n: number }>("SELECT COUNT(*) AS n FROM medications"))?.n ?? 0;
  return { inserted, total };
}

export async function ensureAdmin(): Promise<{ user?: UserRow; created: boolean; promoted: boolean }> {
  const existing = await findUserByEmail(config.adminEmail);
  if (existing) {
    if (existing.role !== "admin") {
      await run("UPDATE users SET role = 'admin' WHERE id = ?", existing.id);
      return { user: { ...existing, role: "admin" }, created: false, promoted: true };
    }
    return { user: existing, created: false, promoted: false };
  }
  if (!config.adminPassword) {
    return { created: false, promoted: false };
  }
  const passwordHash = await hashPassword(config.adminPassword);
  const user = await createUser({
    email: config.adminEmail,
    name: config.adminName,
    passwordHash,
    role: "admin",
  });
  return { user, created: true, promoted: false };
}

export async function ensureInitialInvite(createdBy?: string): Promise<{ code: string; created: boolean }> {
  const count = (await one<{ n: number }>("SELECT COUNT(*) AS n FROM invites"))?.n ?? 0;
  if (count > 0) return { code: "", created: false };
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 6; i++) suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
  const code = `MEDIQUIZ-${suffix}`;
  await run(
    "INSERT INTO invites (code, created_by, note, max_uses, uses, expires_at, revoked, created_at) VALUES (?, ?, ?, ?, 0, ?, 0, ?)",
    code,
    createdBy ?? null,
    "Invitación inicial del equipo",
    25,
    new Date(Date.now() + 30 * 86_400_000).toISOString(),
    nowIso(),
  );
  return { code, created: true };
}

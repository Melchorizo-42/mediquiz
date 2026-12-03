import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { randomBytes } from "node:crypto";
import { all, one, run } from "../db.js";
import { ApiError, asyncRoute, parseBody } from "../http.js";
import { commitImport, countIncompleteMedications, parseImportFile } from "../import.js";
import { getAllMedications, getMedication, getRawMedication } from "../medications.js";
import { mexicoDay, nowIso } from "../time.js";

export const adminRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!/\.(pdf|docx|xlsx|xls|xlsm|csv|txt|text)$/i.test(file.originalname)) {
      callback(new ApiError(400, "Formato no compatible. Usa PDF, DOCX, XLSX, CSV o TXT.", "UNSUPPORTED_FORMAT"));
      return;
    }
    callback(null, true);
  },
});

adminRouter.get(
  "/overview",
  asyncRoute(async (_req, res) => {
    const users = (await one<{ n: number }>("SELECT COUNT(*) AS n FROM users"))?.n ?? 0;
    const medications = (await one<{ n: number }>("SELECT COUNT(*) AS n FROM medications"))?.n ?? 0;
    const activeToday =
      (await one<{ n: number }>(
        "SELECT COUNT(*) AS n FROM daily_activity WHERE day = ? AND (reviews > 0 OR seconds > 0)",
        mexicoDay(),
      ))?.n ?? 0;
    const attemptsToday =
      (await one<{ n: number }>("SELECT COUNT(*) AS n FROM attempts WHERE day = ?", mexicoDay()))?.n ?? 0;
    const invites =
      (await one<{ total: number; active: number }>(
        `SELECT COUNT(*) AS total,
                COALESCE(SUM(CASE WHEN revoked = 0 AND uses < max_uses AND (expires_at IS NULL OR expires_at > ?) THEN 1 ELSE 0 END), 0) AS active
           FROM invites`,
        nowIso(),
      )) ?? { total: 0, active: 0 };
    const imports = await all<{
      id: number;
      filename: string;
      kind: string;
      total: number;
      created: number;
      updated: number;
      skipped: number;
      created_at: string;
      user_name: string;
    }>(
      `SELECT i.*, u.name AS user_name FROM imports i LEFT JOIN users u ON u.id = i.user_id
        ORDER BY i.created_at DESC LIMIT 5`,
    );
    const topUsers = await all<{ id: string; name: string; xp: number }>(
      "SELECT id, name, xp FROM users ORDER BY xp DESC LIMIT 5",
    );
    res.json({
      users,
      medications,
      incomplete: await countIncompleteMedications(),
      activeToday,
      attemptsToday,
      invites,
      imports,
      topUsers,
    });
  }),
);

adminRouter.get(
  "/users",
  asyncRoute(async (_req, res) => {
    const users = await all<{
      id: string;
      name: string;
      email: string;
      role: string;
      xp: number;
      created_at: string;
      attempts: number;
      mastered: number;
      last_activity: string | null;
    }>(
      `SELECT u.id, u.name, u.email, u.role, u.xp, u.created_at,
              (SELECT COUNT(*) FROM attempts a WHERE a.user_id = u.id) AS attempts,
              (SELECT COUNT(*) FROM card_states c WHERE c.user_id = u.id AND c.interval_days >= 7 AND c.reps >= 3) AS mastered,
              (SELECT MAX(a.created_at) FROM attempts a WHERE a.user_id = u.id) AS last_activity
         FROM users u ORDER BY u.created_at`,
    );
    res.json({ users });
  }),
);

adminRouter.get(
  "/invites",
  asyncRoute(async (_req, res) => {
    const invites = await all<{
      code: string;
      note: string;
      max_uses: number;
      uses: number;
      expires_at: string | null;
      revoked: number;
      created_at: string;
      creator: string | null;
    }>(
      `SELECT i.*, u.name AS creator FROM invites i LEFT JOIN users u ON u.id = i.created_by
        ORDER BY i.created_at DESC`,
    );
    res.json({ invites });
  }),
);

const inviteSchema = z.object({
  note: z.string().trim().max(120).optional().default(""),
  maxUses: z.coerce.number().int().min(1).max(100).optional().default(1),
  expiresDays: z.coerce.number().int().min(0).max(365).optional().default(30),
});

function generateInviteCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const part = (length: number) => {
    const bytes = randomBytes(length);
    return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
  };
  return `MQ-${part(4)}-${part(4)}`;
}

adminRouter.post(
  "/invites",
  asyncRoute(async (req, res) => {
    const body = parseBody(inviteSchema, req);
    let code = generateInviteCode();
    while (await one<{ code: string }>("SELECT code FROM invites WHERE code = ?", code)) code = generateInviteCode();
    const expiresAt = body.expiresDays > 0 ? new Date(Date.now() + body.expiresDays * 86_400_000).toISOString() : null;
    await run(
      "INSERT INTO invites (code, created_by, note, max_uses, uses, expires_at, revoked, created_at) VALUES (?, ?, ?, ?, 0, ?, 0, ?)",
      code,
      req.user!.id,
      body.note,
      body.maxUses,
      expiresAt,
      nowIso(),
    );
    res.status(201).json({
      invite: {
        code,
        note: body.note,
        max_uses: body.maxUses,
        uses: 0,
        expires_at: expiresAt,
        revoked: 0,
        created_at: nowIso(),
        creator: req.user!.name,
      },
    });
  }),
);

const revokeSchema = z.object({ revoked: z.boolean() });

adminRouter.patch(
  "/invites/:code",
  asyncRoute(async (req, res) => {
    const body = parseBody(revokeSchema, req);
    const result = await run("UPDATE invites SET revoked = ? WHERE code = ?", body.revoked ? 1 : 0, req.params.code);
    if (!result.changes) throw new ApiError(404, "Invitación no encontrada.", "NOT_FOUND");
    res.json({ ok: true });
  }),
);

const medicationFields = {
  clave: z.string().trim().min(1).max(16).regex(/^\d{1,8}(?:\.\d{1,3})?$/, "La clave debe ser numérica (ej. 0104)."),
  nombre: z.string().trim().min(2).max(160),
  concentracion: z.string().trim().max(120).optional().default(""),
  presentacion: z.string().trim().max(120).optional().default(""),
  cantidad: z.string().trim().max(120).optional().default(""),
  presentacionOriginal: z.string().trim().max(240).optional(),
  fuente: z.string().trim().max(200).optional(),
  fuenteUrl: z.string().trim().max(500).optional().default(""),
  verificado: z.boolean().optional(),
  notaDatos: z.string().trim().max(600).optional().default(""),
};

const createMedicationSchema = z.object(medicationFields);
const updateMedicationSchema = z.object({
  clave: z.string().trim().min(1).max(16).regex(/^\d{1,8}(?:\.\d{1,3})?$/, "La clave debe ser numérica (ej. 0104).").optional(),
  nombre: z.string().trim().min(2).max(160).optional(),
  concentracion: z.string().trim().max(120).optional(),
  presentacion: z.string().trim().max(120).optional(),
  cantidad: z.string().trim().max(120).optional(),
  presentacionOriginal: z.string().trim().max(240).optional(),
  fuente: z.string().trim().max(200).optional(),
  fuenteUrl: z.string().trim().max(500).optional(),
  verificado: z.boolean().optional(),
  notaDatos: z.string().trim().max(600).optional(),
});

function validateSourceUrl(url: string): void {
  if (!url) return;
  try {
    const parsed = new URL(url);
    if (!["http:", "https:"].includes(parsed.protocol)) throw new Error();
  } catch {
    throw new ApiError(400, "La URL de la fuente debe comenzar con http:// o https://.", "INVALID_SOURCE_URL");
  }
}

adminRouter.post(
  "/medications",
  asyncRoute(async (req, res) => {
    const body = parseBody(createMedicationSchema, req);
    if (await one<{ id: number }>("SELECT id FROM medications WHERE clave = ?", body.clave)) {
      throw new ApiError(409, "Ya existe un medicamento con esa clave.", "KEY_TAKEN");
    }
    validateSourceUrl(body.fuenteUrl);
    if (body.verificado && !body.fuenteUrl) {
      throw new ApiError(400, "Para marcar un dato como verificado, indica la URL de la fuente oficial.", "SOURCE_REQUIRED");
    }
    const now = nowIso();
    const original = body.presentacionOriginal ?? [body.concentracion, body.presentacion, body.cantidad].filter(Boolean).join(" ");
    const result = await run(
      `INSERT INTO medications
        (clave, nombre, concentracion, presentacion, cantidad, presentacion_original, fuente, fuente_url, verificado, nota_datos, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       RETURNING id`,
      body.clave,
      body.nombre,
      body.concentracion ?? "",
      body.presentacion ?? "",
      body.cantidad ?? "",
      original,
      body.fuente || "Registro manual",
      body.fuenteUrl,
      body.verificado ? 1 : 0,
      body.notaDatos ?? "",
      now,
      now,
    );
    res.status(201).json({ medication: await getMedication(req.user!.id, Number(result.rows[0]?.id)) });
  }),
);

adminRouter.patch(
  "/medications/:id",
  asyncRoute(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) throw new ApiError(400, "Identificador no válido.", "INVALID_ID");
    const current = await getRawMedication(id);
    if (!current) throw new ApiError(404, "Medicamento no encontrado.", "NOT_FOUND");
    const body = parseBody(updateMedicationSchema, req);
    if (!Object.keys(body).length) throw new ApiError(400, "No hay cambios para guardar.", "EMPTY");
    if (body.clave && body.clave !== current.clave) {
      const taken = await one<{ id: number }>("SELECT id FROM medications WHERE clave = ? AND id <> ?", body.clave, id);
      if (taken) throw new ApiError(409, "Ya existe otro medicamento con esa clave.", "KEY_TAKEN");
    }
    validateSourceUrl(body.fuenteUrl ?? "");
    const fieldsChanged =
      body.concentracion !== undefined || body.presentacion !== undefined || body.cantidad !== undefined || body.presentacionOriginal !== undefined;
    const next = {
      clave: body.clave ?? current.clave,
      nombre: body.nombre ?? current.nombre,
      concentracion: body.concentracion ?? current.concentracion,
      presentacion: body.presentacion ?? current.presentacion,
      cantidad: body.cantidad ?? current.cantidad,
      presentacionOriginal:
        body.presentacionOriginal ??
        (fieldsChanged
          ? [body.concentracion ?? current.concentracion, body.presentacion ?? current.presentacion, body.cantidad ?? current.cantidad]
              .filter(Boolean)
              .join(" ")
          : current.presentacion_original),
      fuente: body.fuente ?? current.fuente,
      fuenteUrl: body.fuenteUrl ?? current.fuente_url,
      verificado: body.verificado ?? Boolean(current.verificado),
      notaDatos: body.notaDatos ?? current.nota_datos,
    };
    if (next.verificado && !next.fuenteUrl) {
      throw new ApiError(400, "Para marcar un dato como verificado, indica la URL de la fuente.", "SOURCE_REQUIRED");
    }
    const coreChanged =
      next.clave !== current.clave ||
      next.nombre !== current.nombre ||
      next.concentracion !== current.concentracion ||
      next.presentacion !== current.presentacion ||
      next.cantidad !== current.cantidad;
    if (coreChanged && body.verificado === undefined) next.verificado = false;
    await run(
      `UPDATE medications SET clave = ?, nombre = ?, concentracion = ?, presentacion = ?, cantidad = ?,
         presentacion_original = ?, fuente = ?, fuente_url = ?, verificado = ?, nota_datos = ?, updated_at = ?
       WHERE id = ?`,
      next.clave,
      next.nombre,
      next.concentracion,
      next.presentacion,
      next.cantidad,
      next.presentacionOriginal,
      next.fuente,
      next.fuenteUrl,
      next.verificado ? 1 : 0,
      next.notaDatos,
      nowIso(),
      id,
    );
    res.json({ medication: await getMedication(req.user!.id, id) });
  }),
);

adminRouter.delete(
  "/medications/:id",
  asyncRoute(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) throw new ApiError(400, "Identificador no válido.", "INVALID_ID");
    const result = await run("DELETE FROM medications WHERE id = ?", id);
    if (!result.changes) throw new ApiError(404, "Medicamento no encontrado.", "NOT_FOUND");
    res.json({ ok: true });
  }),
);

adminRouter.post(
  "/import/parse",
  upload.single("file"),
  asyncRoute(async (req, res) => {
    if (!req.file) throw new ApiError(400, "Selecciona un archivo para importar.", "FILE_REQUIRED");
    const result = await parseImportFile(req.file.buffer, req.file.originalname, req.user!.id);
    res.json(result);
  }),
);

const commitSchema = z.object({
  filename: z.string().trim().min(1).max(200),
  updateExisting: z.boolean().optional().default(false),
  rows: z
    .array(
      z.object({
        clave: z.string().max(16),
        nombre: z.string().max(160),
        concentracion: z.string().max(120).optional(),
        presentacion: z.string().max(120).optional(),
        cantidad: z.string().max(120).optional(),
        presentacionOriginal: z.string().max(240).optional(),
      }),
    )
    .min(1)
    .max(1000),
});

adminRouter.post(
  "/import/commit",
  asyncRoute(async (req, res) => {
    const body = parseBody(commitSchema, req);
    const result = await commitImport(req.user!.id, body.filename, body.rows, body.updateExisting);
    res.json(result);
  }),
);

adminRouter.get(
  "/export.csv",
  asyncRoute(async (req, res) => {
    const meds = await getAllMedications(req.user!.id);
    const escape = (value: string) => `"${value.replace(/"/g, '""')}"`;
    const header = ["CLAVE", "MEDICAMENTO", "CONCENTRACION", "PRESENTACION", "CANTIDAD", "PRESENTACION_ORIGINAL", "FUENTE", "VERIFICADO"];
    const lines = [header.map(escape).join(",")];
    for (const med of meds) {
      lines.push(
        [
          med.clave,
          med.nombre,
          med.concentracion,
          med.presentacion,
          med.cantidad,
          med.presentacionOriginal,
          med.fuente,
          med.verificado ? "SI" : "NO",
        ]
          .map(escape)
          .join(","),
      );
    }
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="mediquiz-catalogo.csv"');
    res.send("\uFEFF" + lines.join("\r\n"));
  }),
);

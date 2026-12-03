import { Router } from "express";
import { z } from "zod";
import { recordActivity } from "../activity.js";
import { ApiError, asyncRoute, parseBody } from "../http.js";
import { getMedication, queryCatalog, type CatalogFilter, type CatalogSort } from "../medications.js";
import { buildStats } from "../stats.js";
import { reviewCard, buildDeck, type CardMode, type DeckSource } from "../study.js";
import type { Grade } from "../srs.js";

export const catalogRouter = Router();

const querySchema = z.object({
  q: z.string().max(100).optional().default(""),
  filter: z.enum(["todos", "dominado", "aprendiendo", "nuevo", "pendiente"]).optional().default("todos"),
  sort: z.enum(["nombre", "clave", "errores"]).optional().default("nombre"),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  pageSize: z.coerce.number().int().min(6).max(100).optional().default(24),
});

catalogRouter.get(
  "/medications",
  asyncRoute(async (req, res) => {
    const parsed = querySchema.safeParse(req.query);
    if (!parsed.success) throw new ApiError(400, "Parámetros de búsqueda no válidos.", "INVALID_QUERY");
    const result = await queryCatalog(req.user!.id, {
      q: parsed.data.q,
      filter: parsed.data.filter as CatalogFilter,
      sort: parsed.data.sort as CatalogSort,
      page: parsed.data.page,
      pageSize: parsed.data.pageSize,
    });
    res.json(result);
  }),
);

catalogRouter.get(
  "/medications/:id",
  asyncRoute(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) throw new ApiError(400, "Identificador no válido.", "INVALID_ID");
    const med = await getMedication(req.user!.id, id);
    if (!med) throw new ApiError(404, "Medicamento no encontrado.", "NOT_FOUND");
    res.json({ medication: med });
  }),
);

const deckSchema = z.object({
  mode: z.enum(["clave", "producto", "mixto", "experto_presentacion", "experto_concentracion", "experto_mixto"]).optional().default("mixto"),
  source: z.enum(["smart", "due", "weak", "nuevo", "todos"]).optional().default("smart"),
  limit: z.coerce.number().int().min(1).max(40).optional().default(10),
});

catalogRouter.get(
  "/study/deck",
  asyncRoute(async (req, res) => {
    const parsed = deckSchema.safeParse(req.query);
    if (!parsed.success) throw new ApiError(400, "Configuración de repaso no válida.", "INVALID_QUERY");
    const deck = await buildDeck(req.user!.id, {
      mode: parsed.data.mode,
      source: parsed.data.source as DeckSource,
      limit: parsed.data.limit,
    });
    res.json(deck);
  }),
);

const reviewSchema = z.object({
  medicationId: z.coerce.number().int().positive(),
  grade: z.coerce.number().int().min(1).max(3),
  mode: z.enum(["clave", "producto", "experto_presentacion", "experto_concentracion"]),
});

catalogRouter.post(
  "/study/review",
  asyncRoute(async (req, res) => {
    const body = parseBody(reviewSchema, req);
    const result = await reviewCard(req.user!.id, body.medicationId, body.grade as Grade, body.mode as CardMode);
    res.json(result);
  }),
);

const timeSchema = z.object({ seconds: z.coerce.number().int().min(1).max(120) });

catalogRouter.post(
  "/activity/time",
  asyncRoute(async (req, res) => {
    const body = parseBody(timeSchema, req);
    await recordActivity(req.user!.id, { seconds: body.seconds });
    res.json({ ok: true });
  }),
);

catalogRouter.get(
  "/stats",
  asyncRoute(async (req, res) => {
    res.json(await buildStats(req.user!.id));
  }),
);

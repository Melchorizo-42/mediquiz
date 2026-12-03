import { Router } from "express";
import { z } from "zod";
import { ApiError, asyncRoute, parseBody } from "../http.js";
import { assertGame, completeGame, gameBests, recordGameAttempt, type GameId } from "../games.js";

export const gamesRouter = Router();

const attemptSchema = z.object({
  game: z.string().max(30),
  medicationId: z.coerce.number().int().positive(),
  correct: z.boolean(),
  responseMs: z.coerce.number().int().min(0).max(120_000).optional().default(0),
});

gamesRouter.post(
  "/attempt",
  asyncRoute(async (req, res) => {
    const body = parseBody(attemptSchema, req);
    assertGame(body.game);
    const result = await recordGameAttempt(req.user!.id, body.game as GameId, body.medicationId, body.correct, body.responseMs);
    res.json(result);
  }),
);

const completeSchema = z.object({
  game: z.string().max(30),
  score: z.coerce.number().int().min(0).max(100),
  total: z.coerce.number().int().min(1).max(100),
  seconds: z.coerce.number().int().min(0).max(1800).optional().default(0),
});

gamesRouter.post(
  "/complete",
  asyncRoute(async (req, res) => {
    const body = parseBody(completeSchema, req);
    assertGame(body.game);
    if (body.score > body.total) throw new ApiError(400, "El puntaje no puede superar el total.", "INVALID_SCORE");
    const result = await completeGame(req.user!.id, body.game as GameId, body.score, body.total, body.seconds);
    res.json(result);
  }),
);

gamesRouter.get("/bests", asyncRoute(async (req, res) => {
  res.json({ bests: await gameBests(req.user!.id) });
}));

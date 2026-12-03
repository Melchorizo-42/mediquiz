import { Router } from "express";
import { z } from "zod";
import { ApiError, asyncRoute, parseBody } from "../http.js";
import { answerQuiz, finishQuiz, getDailyStatus, startQuiz, type QuizMode } from "../quiz.js";

export const quizRouter = Router();

const startSchema = z.object({
  mode: z.enum(["quiz", "daily", "timeattack", "survival"]),
  expert: z.boolean().optional().default(false),
});
const answerSchema = z.object({
  sessionId: z.string().uuid(),
  idx: z.coerce.number().int().min(0).max(49),
  selected: z.coerce.number().int().min(0).max(3),
  responseMs: z.coerce.number().int().min(0).max(300_000).optional().default(0),
});
const finishSchema = z.object({ sessionId: z.string().uuid() });

quizRouter.post(
  "/start",
  asyncRoute(async (req, res) => {
    const { mode, expert } = parseBody(startSchema, req);
    const result = await startQuiz(req.user!.id, mode as QuizMode, expert);
    res.json(result);
  }),
);

quizRouter.post(
  "/answer",
  asyncRoute(async (req, res) => {
    const body = parseBody(answerSchema, req);
    const result = await answerQuiz(req.user!.id, body.sessionId, body.idx, body.selected, body.responseMs);
    res.json(result);
  }),
);

quizRouter.post(
  "/finish",
  asyncRoute(async (req, res) => {
    const body = parseBody(finishSchema, req);
    res.json({ result: await finishQuiz(req.user!.id, body.sessionId) });
  }),
);

quizRouter.get("/daily-status", asyncRoute(async (req, res) => {
  res.json(await getDailyStatus(req.user!.id));
}));

quizRouter.get("/:id", (req, res) => {
  void req;
  res.status(404).json({ error: "Recurso no encontrado.", code: "NOT_FOUND" });
});

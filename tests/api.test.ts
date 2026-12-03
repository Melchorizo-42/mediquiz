import assert from "node:assert/strict";
import test from "node:test";
import { api } from "../src/lib/api";
import { resetForTests } from "../src/lib/progress";
import type { AnswerResponse, CatalogResponse, DailyStatus, QuizResult, QuizStart, Stats } from "../src/lib/types";

test("la API local responde sin red y completa un quiz", async () => {
  resetForTests();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (() => {
    throw new Error("La app estática no debe usar fetch");
  }) as typeof fetch;

  try {
    const catalog = await api.get<CatalogResponse>("/api/medications?q=0101&pageSize=6");
    assert.equal(catalog.items[0]?.clave, "0101");

    const start = await api.post<QuizStart>("/api/quiz/start", { mode: "quiz" });
    assert.equal(start.questions.length, 10);
    for (const question of start.questions) {
      const answer = await api.post<AnswerResponse>("/api/quiz/answer", {
        sessionId: start.sessionId,
        idx: question.idx,
        selected: 0,
        responseMs: 12,
      });
      assert.equal(typeof answer.correct, "boolean");
    }
    const finished = await api.post<{ result: QuizResult }>("/api/quiz/finish", { sessionId: start.sessionId });
    assert.equal(finished.result.total, 10);
    assert.equal(finished.result.review.length, 10);
    const stats = await api.get<Stats>("/api/stats");
    assert.equal(stats.metrics.totalAttempts, 10);
    assert.ok(stats.metrics.xpTotal > 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("el reto diario se completa una vez y queda persistido", async () => {
  resetForTests();
  const start = await api.post<QuizStart>("/api/quiz/start", { mode: "daily" });
  assert.equal(start.questions.length, 5);
  for (const question of start.questions) {
    await api.post<AnswerResponse>("/api/quiz/answer", {
      sessionId: start.sessionId,
      idx: question.idx,
      selected: question.options.length - 1,
      responseMs: 5,
    });
  }
  const finished = await api.post<{ result: QuizResult }>("/api/quiz/finish", { sessionId: start.sessionId });
  assert.equal(finished.result.total, 5);
  const status = await api.get<DailyStatus>("/api/quiz/daily-status");
  assert.equal(status.completed, true);
  const repeat = await api.post<DailyStatus>("/api/quiz/start", { mode: "daily" });
  assert.equal(repeat.completed, true);
});

test("los récords y las revisiones funcionan localmente", async () => {
  resetForTests();
  const review = await api.post("/api/study/review", { medicationId: 1, grade: 3, mode: "clave" });
  assert.ok((review as { xp: number }).xp > 0);
  const complete = await api.post<{ best: number; bonus: number }>("/api/games/complete", {
    game: "memorama",
    score: 6,
    total: 6,
    seconds: 40,
  });
  assert.equal(complete.best, 6);
  assert.ok(complete.bonus > 0);
  const bests = await api.get<{ bests: Record<string, { score: number }> }>("/api/games/bests");
  assert.equal(bests.bests.memorama.score, 6);
});

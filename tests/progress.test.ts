import assert from "node:assert/strict";
import test from "node:test";
import {
  clearProgress,
  exportProgress,
  getBadgesFromState,
  getStats,
  importProgress,
  recordAttempt,
  recordReview,
  recordTime,
  resetForTests,
} from "../src/lib/progress";

test("registra intentos, XP y estadísticas locales", () => {
  resetForTests();
  recordAttempt({ clave: "0101", correct: true, xp: 10, mode: "quiz", questionType: "clave_producto" });
  recordAttempt({ clave: "0101", correct: false, xp: 2, mode: "quiz", questionType: "producto_clave" });
  const stats = getStats();
  assert.equal(stats.metrics.totalAttempts, 2);
  assert.equal(stats.metrics.correctAttempts, 1);
  assert.equal(stats.metrics.accuracy, 50);
  assert.equal(stats.metrics.xpTotal, 12);
  assert.equal(stats.metrics.started, 1);
  assert.equal(stats.errors[0]?.clave, "0101");
  assert.ok(getBadgesFromState().some((badge) => badge.id === "first_review" && badge.earnedAt));
});

test("el repaso aplica SRS y guarda el tiempo de estudio", () => {
  resetForTests();
  const review = recordReview("0101", 3, "clave");
  assert.equal(review.mastered, false);
  assert.ok(review.xp > 0);
  recordTime(40);
  recordTime(20);
  const stats = getStats();
  assert.equal(stats.metrics.timeSeconds, 60);
  assert.equal(stats.metrics.started, 1);
});

test("exporta, valida e importa el progreso", () => {
  resetForTests();
  recordAttempt({ clave: "0101", correct: true, xp: 10, mode: "quiz", questionType: "clave_producto" });
  const exported = exportProgress();
  clearProgress();
  assert.equal(getStats().metrics.totalAttempts, 0);
  importProgress(exported);
  assert.equal(getStats().metrics.totalAttempts, 1);
  assert.equal(getStats().metrics.xpTotal, 10);
  assert.throws(() => importProgress("{}"), /progreso válido/);
  assert.throws(() => importProgress("no es json"), SyntaxError);
});

test("los datos corruptos no se aceptan como progreso", () => {
  resetForTests();
  assert.throws(() => importProgress(JSON.stringify({ version: 1, cards: "roto" })), /progreso válido/);
});

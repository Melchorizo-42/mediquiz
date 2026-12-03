import assert from "node:assert/strict";
import test from "node:test";
import { applyGrade, gradeXp, isMastered, type LocalCard } from "../src/lib/srs";

test("una tarjeta nueva con «no lo recuerdo» vuelve en 10 minutos", () => {
  const now = new Date("2026-12-03T12:00:00.000Z");
  const result = applyGrade(null, 1, now);
  assert.equal(result.intervalDays, 0);
  assert.equal(result.reps, 0);
  assert.equal(result.lapses, 1);
  assert.equal(result.dueAt, new Date(now.getTime() + 10 * 60_000).toISOString());
});

test("tres aciertos perfectos espacian la tarjeta y la dominan", () => {
  let card: LocalCard | null = null;
  const now = new Date("2026-12-03T12:00:00.000Z");
  for (let i = 0; i < 3; i++) {
    const result = applyGrade(card, 3, now);
    card = {
      ...(card ?? { ease: 2.5, intervalDays: 0, reps: 0, lapses: 0, dueAt: now.toISOString(), lastGrade: null, lastReviewedAt: null, firstSeenAt: now.toISOString(), errors: 0 }),
      ...result,
      lastGrade: 3,
      lastReviewedAt: now.toISOString(),
      firstSeenAt: card?.firstSeenAt ?? now.toISOString(),
      errors: card?.errors ?? 0,
    };
  }
  assert.ok(card);
  assert.equal(isMastered(card), true);
  assert.ok(card.intervalDays >= 7);
});

test("un fallo no borra el historial de lapsos ni el XP de calificación", () => {
  const prior: LocalCard = {
    ease: 2.5,
    intervalDays: 7,
    reps: 3,
    lapses: 1,
    dueAt: "2026-12-01T12:00:00.000Z",
    lastGrade: 3,
    lastReviewedAt: "2026-12-01T12:00:00.000Z",
    firstSeenAt: "2026-11-01T12:00:00.000Z",
    errors: 0,
  };
  const result = applyGrade(prior, 1, new Date("2026-12-03T12:00:00.000Z"));
  assert.equal(result.lapses, 2);
  assert.equal(gradeXp(1), 2);
  assert.equal(gradeXp(3), 10);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { applyGrade, isMastered, type CardState } from "./srs.js";

const now = new Date("2026-01-01T12:00:00.000Z");

test("una tarjeta nueva con 'no lo recuerdo' vuelve en 10 minutos", () => {
  const result = applyGrade(null, 1, now);
  assert.equal(result.reps, 0);
  assert.equal(result.lapses, 1);
  assert.equal(result.intervalDays, 0);
  assert.equal(new Date(result.dueAt).getTime(), now.getTime() + 10 * 60_000);
});

test("tres aciertos perfectos espacian la tarjeta y la dominan", () => {
  const first = applyGrade(null, 3, now);
  assert.equal(first.intervalDays, 1);
  assert.equal(first.reps, 1);
  assert.equal(isMastered({ interval_days: first.intervalDays, reps: first.reps }), false);

  const second = applyGrade(
    {
      ease: first.ease,
      interval_days: first.intervalDays,
      reps: first.reps,
      lapses: first.lapses,
      due_at: first.dueAt,
      last_grade: 3,
      last_reviewed_at: now.toISOString(),
      first_seen_at: now.toISOString(),
    },
    3,
    now,
  );
  assert.equal(second.intervalDays, 3);
  assert.equal(second.reps, 2);

  const state: CardState = {
    ease: second.ease,
    interval_days: second.intervalDays,
    reps: second.reps,
    lapses: second.lapses,
    due_at: second.dueAt,
    last_grade: 3,
    last_reviewed_at: now.toISOString(),
    first_seen_at: now.toISOString(),
  };
  const third = applyGrade(state, 3, now);
  assert.ok(third.intervalDays >= 7);
  assert.equal(third.reps, 3);
  assert.equal(isMastered({ interval_days: third.intervalDays, reps: third.reps }), true);
});

test("un fallo no borra el historial de lapsos", () => {
  const state: CardState = {
    ease: 2.5,
    interval_days: 10,
    reps: 4,
    lapses: 1,
    due_at: now.toISOString(),
    last_grade: 3,
    last_reviewed_at: now.toISOString(),
    first_seen_at: now.toISOString(),
  };
  const result = applyGrade(state, 1, now);
  assert.equal(result.reps, 0);
  assert.equal(result.lapses, 2);
  assert.equal(result.intervalDays, 0);
});

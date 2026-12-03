import assert from "node:assert/strict";
import test from "node:test";
import { hydrateMedications } from "../src/lib/progress";
import { generateQuestions, toPublicQuestion } from "../src/lib/quiz";

test("genera un quiz estándar de 10 preguntas con cuatro opciones", () => {
  const { questions } = generateQuestions(hydrateMedications(), "quiz");
  assert.equal(questions.length, 10);
  for (const question of questions) {
    assert.equal(question.options.length, 4);
    assert.ok(question.correct >= 0 && question.correct < 4);
    assert.ok(question.options.every((option) => option.length > 0));
    assert.ok(["producto_clave", "clave_producto"].includes(question.type));
    assert.equal("correct" in toPublicQuestion(question), false);
  }
});

test("el reto diario es determinista para la fecha", () => {
  const meds = hydrateMedications();
  const first = generateQuestions(meds, "daily").questions.map((question) => `${question.type}:${question.context}:${question.options.join("|")}`);
  const second = generateQuestions(meds, "daily").questions.map((question) => `${question.type}:${question.context}:${question.options.join("|")}`);
  assert.deepEqual(first, second);
  assert.equal(first.length, 5);
});

test("el modo experto solo usa presentación o concentración", () => {
  const { questions } = generateQuestions(hydrateMedications(), "quiz", true);
  assert.equal(questions.length, 10);
  for (const question of questions) {
    assert.ok(["clave_presentacion", "clave_concentracion"].includes(question.type));
  }
});

test("supervivencia y contrarreloj generan hasta 30 preguntas", () => {
  const meds = hydrateMedications();
  assert.equal(generateQuestions(meds, "survival").questions.length, 30);
  assert.equal(generateQuestions(meds, "timeattack").questions.length, 30);
  assert.equal(generateQuestions(meds, "timeattack").seconds, 60);
});

import assert from "node:assert/strict";
import test from "node:test";
import { toPostgresPlaceholders } from "./db.js";

test("convierte marcadores ? a parámetros PostgreSQL", () => {
  assert.equal(
    toPostgresPlaceholders("SELECT * FROM medications WHERE clave = ? AND nombre = ?"),
    "SELECT * FROM medications WHERE clave = $1 AND nombre = $2",
  );
});

test("no convierte signos de interrogación dentro de cadenas", () => {
  assert.equal(
    toPostgresPlaceholders("SELECT '¿clave?' AS pregunta, nombre FROM medications WHERE id = ? AND nota = 'ok?'"),
    "SELECT '¿clave?' AS pregunta, nombre FROM medications WHERE id = $1 AND nota = 'ok?'",
  );
});

test("respeta comillas escapadas y comillas dobles", () => {
  assert.equal(
    toPostgresPlaceholders(`SELECT "campo?" FROM t WHERE nota = 'it''s ok?' AND id = ?`),
    `SELECT "campo?" FROM t WHERE nota = 'it''s ok?' AND id = $1`,
  );
});

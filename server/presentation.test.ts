import assert from "node:assert/strict";
import { test } from "node:test";
import { findFormMatches, keyIssue, splitPresentation } from "./presentation.js";

test("separa concentración, forma y cantidad", () => {
  const result = splitPresentation("500 MG 10 TABLETAS");
  assert.equal(result.concentracion, "500 mg");
  assert.equal(result.presentacion, "Tabletas");
  assert.equal(result.cantidad, "10 tabletas");
  assert.deepEqual(result.issues, []);
});

test("conserva el volumen de una ampolleta sin inventar concentración", () => {
  const result = splitPresentation("AMPOLLETA 2 ML");
  assert.equal(result.concentracion, "");
  assert.equal(result.presentacion, "Ampolleta");
  assert.equal(result.cantidad, "2 ml");
  assert.ok(result.issues.some((issue) => issue.code === "SIN_CONCENTRACION"));
});

test("interpreta sobre con contenido", () => {
  const result = splitPresentation("SOBRE DE 20.5 G");
  assert.equal(result.presentacion, "Sobre");
  assert.equal(result.cantidad, "20.5 g");
});

test("detecta la unidad huérfana del documento original", () => {
  const result = splitPresentation("MG 30 TABLETAS");
  assert.equal(result.concentracion, "");
  assert.equal(result.presentacion, "Tabletas");
  assert.equal(result.cantidad, "30 tabletas");
  assert.ok(result.issues.some((issue) => issue.code === "SIN_CONCENTRACION"));
});

test("reconoce la forma repetida en Solución Hartmann", () => {
  const matches = findFormMatches("SOLUCION HARTMANN SOLUCION 1000 ML");
  assert.equal(matches.length, 2);
  assert.equal(matches[1].index, 18);
});

test("marca claves que no tienen exactamente 4 dígitos", () => {
  assert.equal(keyIssue("0104"), null);
  const issue = keyIssue("4308.01");
  assert.ok(issue);
  assert.equal(issue?.code, "CLAVE_NO_ESTANDAR");
});

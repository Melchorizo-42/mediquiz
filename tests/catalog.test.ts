import assert from "node:assert/strict";
import test from "node:test";
import { RAW_CATALOG, warningsFor } from "../src/lib/catalog";
import { queryCatalog } from "../src/lib/progress";

test("el catálogo conserva exactamente 63 registros con claves únicas", () => {
  assert.equal(RAW_CATALOG.length, 63);
  assert.equal(new Set(RAW_CATALOG.map((med) => med.clave)).size, 63);
});

test("conserva las claves y estados auditados", () => {
  const keys = new Set(RAW_CATALOG.map((med) => med.clave));
  assert.equal(keys.has("1207"), true);
  assert.equal(keys.has("1007"), false);
  assert.equal(keys.has("0108"), true);
  assert.equal(keys.has("4308.01"), true);
  assert.equal(RAW_CATALOG.find((med) => med.clave === "1207")?.verificado, true);
  assert.equal(RAW_CATALOG.find((med) => med.clave === "0108")?.verificado, false);
  const pending = ["0108", "1098", "0022", "2714", "1706", "1711"];
  for (const key of pending) assert.equal(keys.has(key), true, `falta ${key}`);
});

test("conserva fuentes y notas de auditoría", () => {
  for (const med of RAW_CATALOG) {
    assert.equal(typeof med.fuente, "string");
    assert.equal(typeof med.fuenteUrl, "string");
    assert.equal(typeof med.verificado, "boolean");
    assert.equal(typeof med.notaDatos, "string");
  }
});

test("0108 y 4308.01 conservan sus advertencias", () => {
  const oxido = RAW_CATALOG.find((med) => med.clave === "0108");
  const hioscina = RAW_CATALOG.find((med) => med.clave === "4308.01");
  assert.ok(oxido);
  assert.ok(hioscina);
  assert.ok(warningsFor(oxido).some((issue) => issue.code === "CLAVE_EN_REVISION"));
  assert.ok(warningsFor(hioscina).some((issue) => issue.code === "CLAVE_NO_ESTANDAR"));
});

test("el buscador funciona por clave y por nombre sin perder ceros", () => {
  const byKey = queryCatalog({ q: "0101", pageSize: 100 });
  assert.equal(byKey.total, 1);
  assert.equal(byKey.items[0].clave, "0101");
  const byName = queryCatalog({ q: "paracetamol", pageSize: 100 });
  assert.ok(byName.total >= 1);
  assert.ok(byName.items.every((med) => `${med.clave} ${med.nombre}`.toLowerCase().includes("paracetamol") || med.nombre.toLowerCase().includes("paracetamol")));
});

test("los filtros y la paginación se calculan localmente", () => {
  const first = queryCatalog({ filter: "todos", pageSize: 10, page: 1 });
  assert.equal(first.total, 63);
  assert.equal(first.items.length, 10);
  assert.equal(first.pages, 7);
  const pending = queryCatalog({ filter: "nuevo", pageSize: 100 });
  assert.equal(pending.total, 63);
  assert.equal(pending.counts.nuevo, 63);
  const dominated = queryCatalog({ filter: "dominado", pageSize: 100 });
  assert.equal(dominated.total, 0);
});

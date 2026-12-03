import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { keyIssue, splitPresentation, type DataIssue } from "../server/presentation.js";

interface SourceRow {
  fila: number;
  clave: string;
  nombre: string;
  presentacionOriginal: string;
}

interface CatalogRow extends SourceRow {
  concentracion: string;
  presentacion: string;
  cantidad: string;
  issues: DataIssue[];
}

const root = process.cwd();
const source: SourceRow[] = JSON.parse(readFileSync(resolve(root, "data/fuente/registros.json"), "utf8"));
const counts = new Map<string, number>();
for (const row of source) counts.set(row.clave, (counts.get(row.clave) ?? 0) + 1);

const catalog: CatalogRow[] = source.map((row) => {
  const parts = splitPresentation(row.presentacionOriginal);
  const issues = [...parts.issues];
  const k = keyIssue(row.clave);
  if (k) issues.push(k);
  if ((counts.get(row.clave) ?? 0) > 1) {
    issues.push({ code: "CLAVE_NO_ESTANDAR", label: "Clave duplicada en el documento", severity: "error" });
  }
  return {
    ...row,
    concentracion: parts.concentracion,
    presentacion: parts.presentacion,
    cantidad: parts.cantidad,
    issues,
  };
});

writeFileSync(resolve(root, "data/catalogo-inicial.json"), JSON.stringify(catalog, null, 2) + "\n", "utf8");

for (const row of catalog) {
  const flags = row.issues.map((i) => i.code).join(",");
  console.log(
    `${row.clave.padEnd(8)} | ${row.nombre.padEnd(32).slice(0, 32)} | ${row.concentracion.padEnd(9)} | ${row.presentacion.padEnd(13)} | ${row.cantidad.padEnd(14)} | ${flags}`,
  );
}
console.log(`\n${catalog.length} registros · ${catalog.filter((r) => r.issues.length).length} con avisos`);

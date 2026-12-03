import { randomUUID } from "node:crypto";
import { one, run, transaction } from "./db.js";
import { ApiError } from "./http.js";
import { getAllMedications, type MedicationDTO } from "./medications.js";
import { findFormMatch, findFormMatches, keyIssue, splitPresentation, type DataIssue } from "./presentation.js";
import { nowIso } from "./time.js";

export type ImportKind = "pdf" | "docx" | "xlsx" | "csv" | "txt";
export type SheetKind = "xlsx" | "csv";

export interface ExistingRef {
  id: number;
  clave: string;
  nombre: string;
  concentracion: string;
  presentacion: string;
  cantidad: string;
}

export interface ImportRow {
  rowId: string;
  line: number;
  clave: string;
  nombre: string;
  concentracion: string;
  presentacion: string;
  cantidad: string;
  presentacionOriginal: string;
  issues: DataIssue[];
  duplicateInFile: boolean;
  existing: ExistingRef | null;
}

export interface ImportStats {
  total: number;
  ready: number;
  withWarnings: number;
  missingConcentration: number;
  missingPresentation: number;
  missingQuantity: number;
  newRecords: number;
  existingRecords: number;
  duplicateInFile: number;
}

export interface ImportParseResult {
  filename: string;
  kind: ImportKind;
  sheet?: string;
  rows: ImportRow[];
  warnings: string[];
  stats: ImportStats;
  preview: string;
}

interface RawRecord {
  clave: string;
  nombre: string;
  presentacionRaw: string;
  concentracion?: string;
  cantidad?: string;
  line: number;
}

const MAX_ROWS = 1000;

function clean(value: string): string {
  return value
    .replace(/\u00a0/g, " ")
    .replace(/[\u200b-\u200d\ufeff]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeHeader(value: string): string {
  return clean(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();
}

function isHeaderLine(line: string): boolean {
  const n = normalizeHeader(line);
  if (!n) return false;
  const tokens = n.split(/\s+/);
  return (
    tokens.includes("CLAVE") ||
    tokens.includes("CLAVES") ||
    tokens.includes("MEDICAMENTO") ||
    tokens.includes("PRESENTACION") ||
    tokens.includes("CODIGO")
  );
}

function isKeyLine(line: string): boolean {
  return /^\d{4}(?:\.\d{1,2})?$/.test(clean(line));
}

function startsWithKey(line: string): boolean {
  return /^\d{4}(?:\.\d{1,2})?(?=\s|$)/.test(clean(line));
}

function isKeyLike(value: string): boolean {
  return /^\d{1,6}(?:\.\d{1,2})?$/.test(clean(value));
}

function normalizeKey(value: string): string {
  return clean(value).replace(/^(\d+)\.0$/, "$1");
}

function detectKind(filename: string): ImportKind {
  const ext = filename.toLowerCase().split(".").pop() ?? "";
  if (ext === "pdf") return "pdf";
  if (ext === "docx") return "docx";
  if (ext === "xlsx" || ext === "xls" || ext === "xlsm") return "xlsx";
  if (ext === "csv") return "csv";
  if (ext === "txt" || ext === "text") return "txt";
  if (ext === "doc") throw new ApiError(400, "El formato .doc antiguo no se puede leer. Guarda el archivo como .docx.", "UNSUPPORTED_DOC");
  throw new ApiError(400, "Formato no compatible. Usa PDF, DOCX, XLSX, CSV o TXT.", "UNSUPPORTED_FORMAT");
}

async function extractText(buffer: Buffer, kind: ImportKind): Promise<string> {
  if (kind === "pdf") {
    try {
      const { PDFParse } = await import("pdf-parse");
      const parser = new PDFParse({ data: buffer });
      const result = await parser.getText();
      await parser.destroy();
      return result.text || "";
    } catch (error) {
      console.error("[mediquiz] error PDF:", error);
      throw new ApiError(
        422,
        "No se pudo leer el PDF. Verifica que tenga texto seleccionable (no solo imágenes) o pégalo como TXT.",
        "PDF_PARSE_ERROR",
      );
    }
  }
  if (kind === "docx") {
    const mammoth = await import("mammoth");
    try {
      const result = await mammoth.extractRawText({ buffer });
      return result.value || "";
    } catch {
      throw new ApiError(422, "No se pudo leer el DOCX. Verifica que no esté dañado.", "DOCX_PARSE_ERROR");
    }
  }
  if (kind === "txt") {
    let text = buffer.toString("utf8");
    if ((text.match(/\uFFFD/g) ?? []).length > 3) text = buffer.toString("latin1");
    return text;
  }
  return "";
}

/** Reconoce filas del tipo "0104 PARACETAMOL 500 MG 10 TABLETAS". */
function splitNameAndPresentation(text: string): { nombre: string; presentacion: string } {
  const forms = findFormMatches(text);
  // "SOLUCION HARTMANN SOLUCION 1000 ML": la primera palabra forma parte del nombre.
  const form = forms.length > 1 && forms[0].index === 0 ? forms[1] : forms[0];
  if (!form) return { nombre: clean(text), presentacion: "" };
  const before = clean(text.slice(0, form.index));
  const fromForm = clean(text.slice(form.index));
  const words = before ? before.split(/\s+/) : [];
  const modifier = /^(\d+(?:[.,]\d+)?|MG|MCG|G|ML|%|UI|DE|X|TABLETAS?|CAPSULAS?|COMPRIMIDOS?|SOBRES?|AMPOLLETAS?|AMPULAS?|FRASCOS?|TARROS?)$/i;
  let keep = words.length;
  while (keep > 0 && modifier.test(words[keep - 1])) keep--;
  const name = words.slice(0, keep).join(" ");
  const prefix = words.slice(keep).join(" ");
  return {
    nombre: name,
    presentacion: clean(`${prefix} ${fromForm}`),
  };
}

function cellsOf(line: string): string[] {
  if (line.includes("\t")) return line.split("\t").map((c) => clean(c));
  if (line.includes("|")) return line.split("|").map((c) => clean(c));
  return [];
}

interface ColumnMap {
  key: number;
  name: number;
  pres: number;
  conc: number;
  qty: number;
}

function headerColumns(cells: string[]): ColumnMap | null {
  const normalized = cells.map(normalizeHeader);
  const find = (pattern: RegExp) => normalized.findIndex((c) => pattern.test(c));
  const key = find(/^(CLAVE|CLAVES|CODIGO)$/);
  const name = find(/^(MEDICAMENTO|NOMBRE|DESCRIPCION|PRODUCTO)$/);
  const pres = find(/^(PRESENTACION|FORMA|FORMA FARMACEUTICA|ENVASE)$/);
  const conc = find(/^(CONCENTRACION|FUERZA|DOSIS)$/);
  const qty = find(/^(CANTIDAD|CONTENIDO|CANTIDAD POR ENVASE|CONTENIDO POR ENVASE)$/);
  if (key < 0 || name < 0) return null;
  return { key, name, pres, conc, qty };
}

function recordsFromDelimited(text: string): RawRecord[] {
  const lines = text.split(/\r?\n/).map((line) => line.replace(/\u00a0/g, " ").trim());
  const records: RawRecord[] = [];
  let columns: ColumnMap | null = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const cells = cellsOf(line);
    if (cells.length >= 2) {
      const header = headerColumns(cells);
      if (header) {
        columns = header;
        continue;
      }
      if (columns) {
        const clave = normalizeKey(cells[columns.key] ?? "");
        if (!isKeyLike(clave)) continue;
        const nombre = clean(cells[columns.name] ?? "");
        const conc = columns.conc >= 0 ? clean(cells[columns.conc] ?? "") : "";
        const qty = columns.qty >= 0 ? clean(cells[columns.qty] ?? "") : "";
        let pres = columns.pres >= 0 ? clean(cells[columns.pres] ?? "") : "";
        if (!pres) {
          pres = cells
            .slice(columns.key + 1)
            .filter((c) => c && c !== nombre && c !== conc && c !== qty)
            .join(" ");
        }
        records.push({ clave, nombre, presentacionRaw: clean([conc, pres, qty].filter(Boolean).join(" ")), concentracion: conc, cantidad: qty, line: i + 1 });
        continue;
      }
      let keyIndex = cells.findIndex((c) => isKeyLike(c));
      if (keyIndex < 0) continue;
      const clave = normalizeKey(cells[keyIndex]);
      if (!/^\d{1,6}(?:\.\d{1,2})?$/.test(clave)) continue;
      const nameIndex = keyIndex + 1;
      const nombre = clean(cells[nameIndex] ?? "");
      const rest = cells.slice(nameIndex + 1).filter(Boolean).join(" ");
      if (!nombre && !rest) continue;
      records.push({ clave, nombre, presentacionRaw: rest, line: i + 1 });
      continue;
    }
    if (isHeaderLine(line)) continue;
    if (isKeyLine(line)) {
      const parts: string[] = [];
      let j = i + 1;
      while (j < lines.length && parts.length < 2) {
        const next = lines[j];
        if (!next) {
          j++;
          continue;
        }
        if (isKeyLine(next) || isHeaderLine(next)) break;
        parts.push(next);
        j++;
      }
      if (!parts.length) continue;
      let nombre = parts[0];
      let presentacion = parts[1] ?? "";
      // Con dos celdas, la primera es el nombre (aunque empiece con "SOLUCIÓN")
      // y la segunda la presentación. Solo partimos una celda única.
      if (!presentacion && findFormMatch(nombre)) {
        const split = splitNameAndPresentation(nombre);
        nombre = split.nombre;
        presentacion = split.presentacion;
      }
      records.push({ clave: clean(line), nombre, presentacionRaw: presentacion, line: i + 1 });
      i = j - 1;
      continue;
    }
    const keyMatch = line.match(/(?:^|\s)(\d{4}(?:\.\d{1,2})?)(?=\s|$)/);
    if (!keyMatch || keyMatch.index === undefined) continue;
    const before = clean(line.slice(0, keyMatch.index));
    const after = clean(line.slice(keyMatch.index + keyMatch[0].length));
    let content = after;
    if (before && /[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]{2,}/.test(before) && !/^\d+[.)]?$/.test(before)) {
      content = `${before} ${after}`.trim();
    }
    if (findFormMatch(content)) {
      const next = lines[i + 1];
      // "SOLUCION HARTMANN" puede ser un nombre; si la siguiente línea trae
      // la presentación con cantidad, no partimos el nombre.
      if (next && !isKeyLine(next) && !startsWithKey(next) && !isHeaderLine(next) && findFormMatch(next) && !/\d/.test(content)) {
        records.push({ clave: keyMatch[1], nombre: clean(content), presentacionRaw: clean(next), line: i + 1 });
        i++;
      } else {
        const split = splitNameAndPresentation(content);
        records.push({ clave: keyMatch[1], nombre: split.nombre, presentacionRaw: split.presentacion, line: i + 1 });
      }
    } else {
      let presentacion = "";
      const next = lines[i + 1];
      if (next && !isKeyLine(next) && !isHeaderLine(next) && findFormMatch(next)) {
        presentacion = clean(next);
        i++;
      }
      records.push({ clave: keyMatch[1], nombre: clean(content), presentacionRaw: presentacion, line: i });
    }
  }
  return records;
}

interface SheetResult {
  records: RawRecord[];
  sheet?: string;
  warning?: string;
}

async function recordsFromSheet(buffer: Buffer): Promise<SheetResult> {
  const XLSX = await import("xlsx");
  const workbook = XLSX.read(buffer, { type: "buffer", raw: false, cellDates: false });
  let best: { records: RawRecord[]; sheet: string; keyCount: number } = { records: [], sheet: "", keyCount: 0 };
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: false, defval: "", blankrows: false });
    const lines = matrix.map((row) => row.map((cell) => clean(cell == null ? "" : String(cell))));
    const records: RawRecord[] = [];
    let header: ColumnMap | null = null;
    let headerRow = -1;
    for (let r = 0; r < Math.min(lines.length, 15); r++) {
      const found = headerColumns(lines[r]);
      if (found) {
        header = found;
        headerRow = r;
        break;
      }
    }
    if (!header) {
      let keyCol = -1;
      let bestCount = 0;
      const width = Math.max(...lines.map((row) => row.length), 0);
      for (let c = 0; c < width; c++) {
        const count = lines.filter((row) => /^\d{3,6}(?:\.\d{1,2})?$/.test(row[c] ?? "")).length;
        if (count > bestCount) {
          bestCount = count;
          keyCol = c;
        }
      }
      if (keyCol < 0) continue;
      header = { key: keyCol, name: keyCol + 1, pres: keyCol + 2, conc: -1, qty: -1 };
    }
    const start = headerRow >= 0 ? headerRow + 1 : 0;
    for (let r = start; r < lines.length; r++) {
      const row = lines[r];
      const clave = normalizeKey(row[header.key] ?? "");
      if (!isKeyLike(clave)) continue;
      const nombre = clean(row[header.name] ?? "");
      const conc = header.conc >= 0 ? clean(row[header.conc] ?? "") : "";
      const qty = header.qty >= 0 ? clean(row[header.qty] ?? "") : "";
      let pres = header.pres >= 0 ? clean(row[header.pres] ?? "") : "";
      if (!pres) {
        pres = row
          .slice(header.name + 1)
          .filter((c, index) => c && header && index + header.name + 1 !== header.conc && index + header.name + 1 !== header.qty)
          .join(" ");
      }
      records.push({
        clave,
        nombre,
        presentacionRaw: clean([conc, pres, qty].filter(Boolean).join(" ")),
        concentracion: conc,
        cantidad: qty,
        line: r + 1,
      });
    }
    const keyCount = records.length;
    if (keyCount > best.keyCount) best = { records, sheet: sheetName, keyCount };
  }
  if (!best.records.length) {
    return { records: [], warning: "No se detectaron claves en ninguna hoja del archivo." };
  }
  const warning =
    workbook.SheetNames.length > 1
      ? `El archivo tiene ${workbook.SheetNames.length} hojas; se analizó “${best.sheet}”, la que contiene más claves.`
      : undefined;
  return { records: best.records, sheet: best.sheet, warning };
}

async function rowsFromRecords(records: RawRecord[], userId: string): Promise<ImportRow[]> {
  const existingByName = new Map<string, MedicationDTO>();
  for (const med of await getAllMedications(userId)) existingByName.set(med.clave, med);
  const counts = new Map<string, number>();
  for (const record of records) counts.set(record.clave, (counts.get(record.clave) ?? 0) + 1);

  return records.map((record) => {
    const clave = normalizeKey(record.clave);
    const nombre = clean(record.nombre);
    const parsed = splitPresentation(record.presentacionRaw);
    const concentracion = clean(record.concentracion ?? "") || parsed.concentracion;
    const cantidad = clean(record.cantidad ?? "") || parsed.cantidad;
    const presentacion = parsed.presentacion;
    const issues = [...parsed.issues];
    if (record.concentracion?.trim()) {
      const index = issues.findIndex((i) => i.code === "SIN_CONCENTRACION");
      if (index >= 0) issues.splice(index, 1);
    }
    if (record.cantidad?.trim()) {
      const index = issues.findIndex((i) => i.code === "SIN_CANTIDAD");
      if (index >= 0) issues.splice(index, 1);
    }
    if (!nombre) {
      issues.push({ code: "SIN_NOMBRE", label: "Nombre del medicamento no detectado", severity: "error" });
    }
    const keyProblem = keyIssue(clave);
    if (keyProblem) issues.push(keyProblem);
    if (/^\d{1,3}$/.test(clave)) {
      const existingIssue = issues.find((i) => i.code === "CLAVE_NO_ESTANDAR");
      if (existingIssue) {
        existingIssue.label = "Clave de menos de 4 dígitos: revisa si se perdió un cero inicial";
      }
    }
    const existing = existingByName.get(clave);
    return {
      rowId: randomUUID(),
      line: record.line,
      clave,
      nombre,
      concentracion,
      presentacion,
      cantidad,
      presentacionOriginal: clean(record.presentacionRaw),
      issues,
      duplicateInFile: (counts.get(clave) ?? 0) > 1,
      existing: existing
        ? {
            id: existing.id,
            clave: existing.clave,
            nombre: existing.nombre,
            concentracion: existing.concentracion,
            presentacion: existing.presentacion,
            cantidad: existing.cantidad,
          }
        : null,
    };
  });
}

function computeStats(rows: ImportRow[]): ImportStats {
  return {
    total: rows.length,
    ready: rows.filter((r) => r.clave && r.nombre && !r.issues.some((i) => i.severity === "error")).length,
    withWarnings: rows.filter((r) => r.issues.length > 0).length,
    missingConcentration: rows.filter((r) => !r.concentracion).length,
    missingPresentation: rows.filter((r) => !r.presentacion).length,
    missingQuantity: rows.filter((r) => !r.cantidad).length,
    newRecords: rows.filter((r) => !r.existing).length,
    existingRecords: rows.filter((r) => Boolean(r.existing)).length,
    duplicateInFile: rows.filter((r) => r.duplicateInFile).length,
  };
}

export async function parseImportFile(buffer: Buffer, filename: string, userId: string): Promise<ImportParseResult> {
  const kind = detectKind(filename);
  const warnings: string[] = [];
  let records: RawRecord[] = [];
  let preview = "";
  let sheet: string | undefined;

  if (kind === "xlsx" || kind === "csv") {
    const result = await recordsFromSheet(buffer);
    records = result.records;
    sheet = result.sheet;
    if (result.warning) warnings.push(result.warning);
    preview = `Archivo ${kind.toUpperCase()} · ${records.length} claves detectadas`;
  } else {
    const text = await extractText(buffer, kind);
    preview = clean(text).slice(0, 1400);
    if (!text.trim()) {
      warnings.push("El archivo no contiene texto legible. Si es un PDF escaneado, necesitas una versión con texto seleccionable.");
    } else {
      records = recordsFromDelimited(text);
    }
  }

  if (records.length > MAX_ROWS) {
    warnings.push(`Se detectaron ${records.length} filas; se muestran las primeras ${MAX_ROWS}. Divide el archivo para importar el resto.`);
    records = records.slice(0, MAX_ROWS);
  }
  if (!records.length) {
    warnings.push("No se detectaron claves de 4 dígitos con el formato esperado. Revisa el texto de vista previa y edita manualmente si hace falta.");
  }
  const rows = await rowsFromRecords(records, userId);
  const stats = computeStats(rows);
  if (rows.some((r) => /^\d{1,3}$/.test(r.clave))) {
    warnings.push("Hay claves de menos de 4 dígitos. Si el archivo venía de Excel, revisa si se perdieron ceros iniciales antes de confirmar.");
  }
  if (rows.some((r) => !r.nombre)) {
    warnings.push("Algunas filas no tienen nombre de medicamento; están marcadas para corrección manual.");
  }
  if (kind === "pdf" && rows.length) {
    warnings.push("El texto de un PDF puede alterar el orden de columnas. Revisa cada fila antes de importar.");
  }
  warnings.push("Las claves se guardan como texto y conservan sus ceros iniciales. Nada se importa hasta que confirmes.");

  return {
    filename,
    kind,
    sheet,
    rows,
    warnings,
    stats,
    preview,
  };
}

export interface CommitRowInput {
  clave: string;
  nombre: string;
  concentracion?: string;
  presentacion?: string;
  cantidad?: string;
  presentacionOriginal?: string;
}

export interface CommitResult {
  created: number;
  updated: number;
  skipped: number;
  total: number;
}

export async function commitImport(
  userId: string,
  filename: string,
  rows: CommitRowInput[],
  updateExisting: boolean,
): Promise<CommitResult> {
  if (!rows.length) throw new ApiError(400, "No hay filas para importar.", "EMPTY_IMPORT");
  const prepared = rows.map((row, index) => {
    const clave = normalizeKey(row.clave ?? "");
    const nombre = clean(row.nombre ?? "");
    const concentracion = clean(row.concentracion ?? "");
    const presentacion = clean(row.presentacion ?? "");
    const cantidad = clean(row.cantidad ?? "");
    const original = clean(row.presentacionOriginal ?? "");
    if (!/^\d{1,8}(?:\.\d{1,3})?$/.test(clave)) {
      throw new ApiError(400, `Fila ${index + 1}: la clave “${clave}” no es válida.`, "INVALID_KEY");
    }
    if (nombre.length < 2 || nombre.length > 160) {
      throw new ApiError(400, `Fila ${index + 1}: el nombre debe tener entre 2 y 160 caracteres.`, "INVALID_NAME");
    }
    if ([concentracion, presentacion, cantidad].some((value) => value.length > 120)) {
      throw new ApiError(400, `Fila ${index + 1}: concentración, presentación o cantidad demasiado largas.`, "INVALID_FIELD");
    }
    return { clave, nombre, concentracion, presentacion, cantidad, original };
  });
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const row of prepared) {
    if (seen.has(row.clave)) duplicates.add(row.clave);
    seen.add(row.clave);
  }
  if (duplicates.size) {
    throw new ApiError(
      409,
      `Hay claves repetidas en la selección: ${Array.from(duplicates).slice(0, 8).join(", ")}. Deja solo una fila por clave.`,
      "DUPLICATE_IN_PAYLOAD",
      { claves: Array.from(duplicates) },
    );
  }
  const now = nowIso();
  let created = 0;
  let updated = 0;
  let skipped = 0;
  await transaction(async () => {
    for (const row of prepared) {
      const current = await one<{ id: number }>("SELECT id FROM medications WHERE clave = ?", row.clave);
      if (current) {
        if (!updateExisting) {
          skipped++;
          continue;
        }
        await run(
          `UPDATE medications SET nombre = ?, concentracion = ?, presentacion = ?, cantidad = ?,
             presentacion_original = ?, fuente = ?, fuente_url = '', verificado = 0, nota_datos = '', updated_at = ?
           WHERE clave = ?`,
          row.nombre,
          row.concentracion,
          row.presentacion,
          row.cantidad,
          row.original,
          `Importado: ${filename}`.slice(0, 200),
          now,
          row.clave,
        );
        updated++;
      } else {
        await run(
          `INSERT INTO medications
             (clave, nombre, concentracion, presentacion, cantidad, presentacion_original, fuente, fuente_url, verificado, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, '', 0, ?, ?)`,
          row.clave,
          row.nombre,
          row.concentracion,
          row.presentacion,
          row.cantidad,
          row.original,
          `Importado: ${filename}`.slice(0, 200),
          now,
          now,
        );
        created++;
      }
    }
    await run(
      "INSERT INTO imports (user_id, filename, kind, total, created, updated, skipped, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      userId,
      filename.slice(0, 200),
      filename.split(".").pop()?.toLowerCase() ?? "desconocido",
      prepared.length,
      created,
      updated,
      skipped,
      now,
    );
  });
  return { created, updated, skipped, total: prepared.length };
}

export async function countIncompleteMedications(): Promise<number> {
  return (
    (await one<{ n: number }>(
      "SELECT COUNT(*) AS n FROM medications WHERE concentracion = '' OR presentacion = '' OR cantidad = ''",
    ))?.n ?? 0
  );
}

import { all, one } from "./db.js";
import { keyIssue, splitPresentation, type DataIssue } from "./presentation.js";

export interface MedicationRow {
  id: number;
  clave: string;
  nombre: string;
  concentracion: string;
  presentacion: string;
  cantidad: string;
  presentacion_original: string;
  fuente: string;
  fuente_url: string;
  verificado: number;
  nota_datos: string;
  created_at: string;
  updated_at: string;
}

export interface ProgressInfo {
  status: "nuevo" | "aprendiendo" | "dominado";
  dueAt: string | null;
  due: boolean;
  reps: number;
  intervalDays: number;
  errors: number;
  lastReviewedAt: string | null;
}

export interface MedicationDTO {
  id: number;
  clave: string;
  nombre: string;
  concentracion: string;
  presentacion: string;
  cantidad: string;
  presentacionOriginal: string;
  fuente: string;
  fuenteUrl: string;
  verificado: boolean;
  notaDatos: string;
  createdAt: string;
  updatedAt: string;
  progress: ProgressInfo;
  warnings: DataIssue[];
}

interface CatalogRow extends MedicationRow {
  reps: number | null;
  interval_days: number | null;
  due_at: string | null;
  last_reviewed_at: string | null;
  errors: number;
}

function warningsFor(row: MedicationRow): DataIssue[] {
  const issues: DataIssue[] = [];
  const key = keyIssue(row.clave);
  if (key) issues.push(key);
  if (!row.concentracion.trim()) {
    issues.push({
      code: "SIN_CONCENTRACION",
      label: "Concentración no indicada",
      severity: "warning",
    });
  }
  if (!row.presentacion.trim()) {
    issues.push({ code: "SIN_PRESENTACION", label: "Presentación vacía", severity: "error" });
  }
  if (!row.cantidad.trim()) {
    issues.push({ code: "SIN_CANTIDAD", label: "Cantidad por envase no indicada", severity: "warning" });
  }
  if (row.nota_datos.includes("Requiere revisión humana")) {
    issues.push({ code: "CLAVE_EN_REVISION", label: "Clave en revisión: no coincide con el compendio oficial", severity: "warning" });
  }
  return issues;
}

export function toMedicationDTO(row: CatalogRow): MedicationDTO {
  const mastered = (row.interval_days ?? 0) >= 7 && (row.reps ?? 0) >= 3;
  const status: ProgressInfo["status"] = mastered ? "dominado" : row.reps !== null ? "aprendiendo" : "nuevo";
  return {
    id: row.id,
    clave: row.clave,
    nombre: row.nombre,
    concentracion: row.concentracion,
    presentacion: row.presentacion,
    cantidad: row.cantidad,
    presentacionOriginal: row.presentacion_original,
    fuente: row.fuente,
    fuenteUrl: row.fuente_url,
    verificado: Boolean(row.verificado),
    notaDatos: row.nota_datos,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    progress: {
      status,
      dueAt: row.due_at,
      due: Boolean(row.due_at && new Date(row.due_at).getTime() <= Date.now()),
      reps: row.reps ?? 0,
      intervalDays: row.interval_days ?? 0,
      errors: row.errors ?? 0,
      lastReviewedAt: row.last_reviewed_at,
    },
    warnings: warningsFor(row),
  };
}

const BASE_SELECT = `
  SELECT m.*,
         cs.reps, cs.interval_days, cs.due_at, cs.last_reviewed_at,
         (SELECT COUNT(*) FROM attempts a WHERE a.user_id = ? AND a.medication_id = m.id AND a.correct = 0) AS errors
    FROM medications m
    LEFT JOIN card_states cs ON cs.medication_id = m.id AND cs.user_id = ?
`;

export async function getAllMedications(userId: string): Promise<MedicationDTO[]> {
  return (
    await all<CatalogRow>(BASE_SELECT + " ORDER BY LOWER(m.nombre), m.clave", userId, userId)
  ).map(toMedicationDTO);
}

export async function getMedication(userId: string, id: number): Promise<MedicationDTO | undefined> {
  const row = await one<CatalogRow>(BASE_SELECT + " WHERE m.id = ?", userId, userId, id);
  return row ? toMedicationDTO(row) : undefined;
}

export async function getRawMedication(id: number): Promise<MedicationRow | undefined> {
  return one<MedicationRow>("SELECT * FROM medications WHERE id = ?", id);
}

export async function getMedicationByClave(clave: string): Promise<MedicationRow | undefined> {
  return one<MedicationRow>("SELECT * FROM medications WHERE clave = ?", clave);
}

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export type CatalogFilter = "todos" | "dominado" | "aprendiendo" | "nuevo" | "pendiente";
export type CatalogSort = "nombre" | "clave" | "errores";

export interface CatalogQuery {
  q?: string;
  filter?: CatalogFilter;
  sort?: CatalogSort;
  page?: number;
  pageSize?: number;
}

export async function queryCatalog(userId: string, query: CatalogQuery): Promise<{
  items: MedicationDTO[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
  counts: Record<string, number>;
}> {
  const allMeds = await getAllMedications(userId);
  const counts = {
    todos: allMeds.length,
    dominado: allMeds.filter((m) => m.progress.status === "dominado").length,
    aprendiendo: allMeds.filter((m) => m.progress.status === "aprendiendo").length,
    nuevo: allMeds.filter((m) => m.progress.status === "nuevo").length,
    pendiente: allMeds.filter((m) => m.progress.status !== "dominado").length,
  };
  const terms = normalize(query.q ?? "")
    .split(/\s+/)
    .filter(Boolean);
  let items = allMeds;
  if (terms.length) {
    items = items.filter((m) => {
      const haystack = normalize(
        [m.clave, m.nombre, m.concentracion, m.presentacion, m.cantidad].join(" "),
      );
      return terms.every((term) => haystack.includes(term));
    });
  }
  const filter = query.filter ?? "todos";
  if (filter !== "todos") {
    items = items.filter((m) =>
      filter === "pendiente" ? m.progress.status !== "dominado" : m.progress.status === filter,
    );
  }
  const sort = query.sort ?? "nombre";
  items = [...items].sort((a, b) => {
    if (sort === "clave") return a.clave.localeCompare(b.clave, "es", { numeric: true });
    if (sort === "errores") return b.progress.errors - a.progress.errors || a.nombre.localeCompare(b.nombre, "es");
    return a.nombre.localeCompare(b.nombre, "es", { sensitivity: "base" }) || a.clave.localeCompare(b.clave, "es", { numeric: true });
  });
  const total = items.length;
  const pageSize = Math.min(100, Math.max(6, query.pageSize ?? 24));
  const page = Math.max(1, query.page ?? 1);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const start = (page - 1) * pageSize;
  return { items: items.slice(start, start + pageSize), total, page, pageSize, pages, counts };
}

export function parsePresentationFields(raw: string): ReturnType<typeof splitPresentation> {
  return splitPresentation(raw);
}

export async function uniqueNameMedications(userId: string): Promise<MedicationDTO[]> {
  const allMeds = await getAllMedications(userId);
  const nameCounts = new Map<string, number>();
  for (const med of allMeds) nameCounts.set(med.nombre, (nameCounts.get(med.nombre) ?? 0) + 1);
  return allMeds.filter((m) => nameCounts.get(m.nombre) === 1);
}

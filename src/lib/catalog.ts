import rawCatalog from "../../data/catalogo-verificado.json";
import type { DataIssue, Medication } from "./types";

export interface RawMedication {
  fila?: number;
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
  issues?: DataIssue[];
}

export const RAW_CATALOG = rawCatalog as RawMedication[];

export function keyIssue(clave: string): DataIssue | null {
  if (!/^\d{4}$/.test(clave)) {
    return {
      code: "CLAVE_NO_ESTANDAR",
      label: "La clave no tiene exactamente 4 dígitos; se conserva tal como aparece",
      severity: "warning",
    };
  }
  return null;
}

export function warningsFor(med: RawMedication): DataIssue[] {
  const issues: DataIssue[] = [];
  const key = keyIssue(med.clave);
  if (key) issues.push(key);
  if (!med.concentracion.trim()) {
    issues.push({ code: "SIN_CONCENTRACION", label: "Concentración no indicada", severity: "warning" });
  }
  if (!med.presentacion.trim()) {
    issues.push({ code: "SIN_PRESENTACION", label: "Presentación vacía", severity: "error" });
  }
  if (!med.cantidad.trim()) {
    issues.push({ code: "SIN_CANTIDAD", label: "Cantidad por envase no indicada", severity: "warning" });
  }
  if (med.notaDatos.includes("Requiere revisión humana")) {
    issues.push({
      code: "CLAVE_EN_REVISION",
      label: "Clave en revisión: no coincide con el compendio oficial",
      severity: "warning",
    });
  }
  return issues;
}

export function presentationLabel(med: Pick<Medication, "presentacion" | "cantidad">): string {
  const parts = [med.presentacion, med.cantidad].filter(Boolean);
  return parts.length ? parts.join(" · ") : "No indicada";
}

export function descriptor(med: Pick<Medication, "nombre" | "concentracion" | "presentacion" | "cantidad">): string {
  const parts = [med.nombre];
  if (med.concentracion && !med.concentracion.toLowerCase().startsWith("no aplica")) parts.push(med.concentracion);
  const form = [med.presentacion, med.cantidad].filter(Boolean).join(" · ");
  if (form) parts.push(form);
  return parts.join(" · ");
}

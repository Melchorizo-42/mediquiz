export type DataIssueCode =
  | "CLAVE_NO_ESTANDAR"
  | "SIN_CONCENTRACION"
  | "SIN_CANTIDAD"
  | "SIN_PRESENTACION"
  | "SIN_NOMBRE"
  | "CLAVE_EN_REVISION"
  | "TEXTO_NO_RECONOCIDO";

export interface DataIssue {
  code: DataIssueCode;
  label: string;
  severity: "warning" | "error";
}

export interface PresentationParts {
  concentracion: string;
  presentacion: string;
  cantidad: string;
  issues: DataIssue[];
}

const FORMS: Array<{ re: RegExp; label: string }> = [
  { re: /\bFRASCO\s+AMPULA\b/, label: "Frasco ámpula" },
  { re: /\bAMPOLLETAS?\b/, label: "Ampolleta" },
  { re: /\bAMPULAS?\b/, label: "Ampolleta" },
  { re: /\bTABLETAS?\b/, label: "Tabletas" },
  { re: /\bCOMPRIMIDOS?\b/, label: "Comprimidos" },
  { re: /\bCAPSULAS?\b/, label: "Cápsulas" },
  { re: /\bSOBRES?\b/, label: "Sobre" },
  { re: /\bGOTERO\b/, label: "Gotero" },
  { re: /\bSOLUCION\b/, label: "Solución" },
  { re: /\bAEROSOL\b/, label: "Aerosol" },
  { re: /\bPOLVO\b/, label: "Polvo" },
  { re: /\bINYECTABLE\b/, label: "Inyectable" },
  { re: /\bTARRO\b/, label: "Tarro" },
  { re: /\bJARABE\b/, label: "Jarabe" },
  { re: /\bSUSPENSION\b/, label: "Suspensión" },
  { re: /\bCREMA\b/, label: "Crema" },
  { re: /\bUNGUENTO\b/, label: "Ungüento" },
  { re: /\bSUPOSITORIOS?\b/, label: "Supositorio" },
  { re: /\bPARCHE\b/, label: "Parche" },
];

const PACK_NOUNS = /^(TABLETAS?|CAPSULAS?|COMPRIMIDOS?|SOBRES?|AMPOLLETAS?|AMPULAS?|FRASCOS?|TARROS?|DOSIS)$/;
const PACK_LABELS: Record<string, string> = {
  TABLETA: "tableta",
  TABLETAS: "tabletas",
  CAPSULA: "cápsula",
  CAPSULAS: "cápsulas",
  COMPRIMIDO: "comprimido",
  COMPRIMIDOS: "comprimidos",
  SOBRE: "sobre",
  SOBRES: "sobres",
  AMPOLLETA: "ampolleta",
  AMPOLLETAS: "ampolletas",
  AMPULA: "ampolleta",
  AMPULAS: "ampolletas",
  FRASCO: "frasco",
  FRASCOS: "frascos",
  TARRO: "tarro",
  TARROS: "tarros",
  DOSIS: "dosis",
};
const UNITS = /^(MG|MCG|G|ML|%|UI|DOSIS)$/;
const STRENGTH_UNITS = new Set(["MG", "MCG", "G", "%", "UI"]);
const VOLUME_UNITS = new Set(["ML", "G"]);

function fold(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[.,;]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeNumber(value: string): string {
  return value.replace(",", ".").replace(/^0+(?=\d)/, "");
}

function unitLabel(unit: string): string {
  const u = unit.toLowerCase();
  return u === "mcg" ? "mcg" : u;
}

interface Token {
  raw: string;
  number: string;
  unit: string;
  start: number;
  end: number;
}

function findTokens(text: string): Token[] {
  const tokens: Token[] = [];
  const re =
    /(\d+(?:[.,]\d+)?)\s*(MG|MCG|G|ML|%|UI|DOSIS|TABLETAS?|CAPSULAS?|COMPRIMIDOS?|SOBRES?|AMPOLLETAS?|AMPULAS?|FRASCOS?|TARROS?)\b/g;
  for (const match of text.matchAll(re)) {
    tokens.push({
      raw: match[0],
      number: normalizeNumber(match[1]),
      unit: match[2],
      start: match.index ?? 0,
      end: (match.index ?? 0) + match[0].length,
    });
  }
  return tokens;
}

export function findFormMatches(text: string): Array<{ label: string; index: number; length: number }> {
  // Conserva la longitud para poder rebanar el texto original con los mismos índices.
  const folded = text
    .toUpperCase()
    .split("")
    .map((char) => char.normalize("NFD")[0] ?? char)
    .join("");
  const matches: Array<{ label: string; index: number; length: number }> = [];
  for (const candidate of FORMS) {
    const re = new RegExp(candidate.re.source, "g");
    for (const match of folded.matchAll(re)) {
      if (match.index === undefined) continue;
      matches.push({ label: candidate.label, index: match.index, length: match[0].length });
    }
  }
  return matches.sort((a, b) => a.index - b.index || b.length - a.length);
}

export function findFormMatch(text: string): { label: string; index: number; length: number } | null {
  return findFormMatches(text)[0] ?? null;
}

/**
 * Divide la presentación original (texto libre del documento) en concentración,
 * forma farmacéutica y cantidad. No inventa valores: si un dato no está, queda vacío.
 */
export function splitPresentation(raw: string): PresentationParts {
  const issues: DataIssue[] = [];
  let text = fold(raw)
    .replace(/\bDE\s+(?=\d)/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!text) {
    return {
      concentracion: "",
      presentacion: "",
      cantidad: "",
      issues: [
        { code: "SIN_PRESENTACION", label: "Presentación vacía en el documento", severity: "warning" },
      ],
    };
  }

  // Corrige el caso " MG 30 TABLETAS": la unidad quedó huérfana.
  const orphanUnit = /^MG\b/.test(text);
  if (orphanUnit) text = text.replace(/^MG\b\s*/, "");

  let form: { label: string; match: RegExpMatchArray } | null = null;
  for (const candidate of FORMS) {
    const match = text.match(candidate.re);
    if (match?.index !== undefined) {
      if (!form || match.index < form.match.index!) form = { label: candidate.label, match };
    }
  }

  const tokens = findTokens(text);
  let concentracion = "";
  let cantidad = "";
  let strengthToken: Token | undefined;
  let quantityToken: Token | undefined;

  const formStart = form?.match.index ?? Number.POSITIVE_INFINITY;
  const formEnd = form ? formStart + form.match[0].length : -1;

  // Concentración al inicio: "500 MG 30 TABLETAS".
  const leading = tokens.find((t) => t.start === 0 || text.slice(0, t.start).trim() === "");
  if (leading && STRENGTH_UNITS.has(leading.unit)) {
    strengthToken = leading;
    concentracion = `${leading.number} ${unitLabel(leading.unit)}`;
  }

  // Concentración después de la forma: "AEROSOL 100 MCG", "INYECTABLE 1 G".
  if (!strengthToken) {
    const afterForm = tokens.find((t) => t.start >= formEnd && /^\s*(DE\s+)?$/.test(text.slice(formEnd, t.start)));
    if (afterForm && STRENGTH_UNITS.has(afterForm.unit) && ["Aerosol", "Inyectable"].includes(form?.label ?? "")) {
      strengthToken = afterForm;
      concentracion = `${afterForm.number} ${unitLabel(afterForm.unit)}`;
    }
  }

  // Cantidad: conteo de piezas o volumen/contenido del envase.
  const countToken = tokens.find((t) => {
    if (t === strengthToken) return false;
    const after = text.slice(t.end).trim();
    return after === "" && PACK_NOUNS.test(t.unit);
  });
  if (countToken) {
    quantityToken = countToken;
    cantidad = `${countToken.number} ${PACK_LABELS[countToken.unit] ?? countToken.unit.toLowerCase()}`;
  } else {
    const volume = tokens.find(
      (t) =>
        t !== strengthToken &&
        VOLUME_UNITS.has(t.unit) &&
        (t.unit === "ML" || formStart < t.start) &&
        !(t.unit === "G" && form?.label === "Inyectable"),
    );
    if (volume) {
      quantityToken = volume;
      cantidad = `${volume.number} ${unitLabel(volume.unit)}`;
    }
  }

  // "18 SOBRES": el número está antes de la forma y no es concentración.
  if (!cantidad && form) {
    const beforeForm = tokens.find((t) => t.end <= formStart && PACK_NOUNS.test(t.unit));
    if (beforeForm) {
      quantityToken = beforeForm;
      cantidad = `${beforeForm.number} ${beforeForm.unit.toLowerCase()}`;
    }
  }

  if (!concentracion) {
    issues.push({
      code: "SIN_CONCENTRACION",
      label: "Concentración no indicada en el documento",
      severity: "warning",
    });
  }
  if (!form) {
    issues.push({
      code: "SIN_PRESENTACION",
      label: "No se reconoció la forma farmacéutica",
      severity: "warning",
    });
  }
  if (
    !cantidad &&
    ["Tabletas", "Comprimidos", "Cápsulas", "Sobre", "Ampolleta", "Tarro"].includes(form?.label ?? "")
  ) {
    issues.push({ code: "SIN_CANTIDAD", label: "Cantidad por envase no indicada", severity: "warning" });
  }

  // Detecta texto que no se pudo clasificar (sin contar la forma, unidad huérfana ni conectores).
  let leftover = text;
  for (const token of tokens) {
    leftover = leftover.replace(token.raw, " ");
  }
  if (form) leftover = leftover.replace(form.match[0], " ");
  leftover = leftover
    .replace(/\b(DE|CON|Y|X|POR)\b/g, " ")
    .replace(/\bMG\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (leftover) {
    issues.push({
      code: "TEXTO_NO_RECONOCIDO",
      label: `Texto sin clasificar: “${leftover}”`,
      severity: "warning",
    });
  }

  return {
    concentracion,
    presentacion: form?.label ?? "",
    cantidad,
    issues,
  };
}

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

export function displayFicha(med: {
  clave: string;
  nombre: string;
  concentracion: string;
  presentacion: string;
  cantidad: string;
}): string {
  const parts = [med.nombre];
  if (med.concentracion) parts.push(med.concentracion);
  const form = [med.presentacion, med.cantidad].filter(Boolean).join(" · ");
  if (form) parts.push(form);
  return `${med.clave} · ${parts.join(" · ")}`;
}

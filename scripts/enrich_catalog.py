"""Cruza el catálogo del documento con el Compendio V23092026 y genera
data/catalogo-verificado.json. Conserva las claves del documento salvo la
reclasificación documentada de 1007 → 1207; las demás discrepancias quedan
registradas en notaDatos.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "data" / "catalogo-inicial.json"
OUT = ROOT / "data" / "catalogo-verificado.json"

rows = json.loads(SOURCE.read_text(encoding="utf-8"))

# Reclasificación aprobada: la clave oficial de hioscina 20 mg/1 ml es 1207.
KEY_REMAP = {"1007": "1207"}

# Correcciones y enriquecimiento revisados contra el compendio (V23092026).
OVERRIDES = {
    "4241": {"concentracion": "8 mg"},
    "2176": {"concentracion": "0.1%"},
    "3622": {"concentracion": "Glucosa 13.5 g + cloruro de potasio 1.5 g + cloruro de sodio 2.6 g + citrato trisódico 2.9 g por sobre"},
    "3623": {"concentracion": "Glucosa 20 g + cloruro de potasio 1.5 g + cloruro de sodio 3.5 g + citrato trisódico 2.9 g por sobre"},
    "2623": {"concentracion": "186 mg/ml equivalentes de ácido valproico"},
    "7033": {"concentracion": "500 mg/5 ml"},
    "0106": {"concentracion": "100 mg/ml"},
    "0103": {"concentracion": "300 mg", "presentacion": "Tableta efervescente"},
    "1206": {"cantidad": "10 tabletas"},
    "1007": {"concentracion": "20 mg/1 ml"},
    "1241": {"concentracion": "10 mg/2 ml"},
    "1243": {"concentracion": "4 mg/ml", "cantidad": "20 ml"},
    "5943": {"concentracion": "20 mg/ml", "presentacion": "Suspensión oral"},
    "5944": {"concentracion": "40 mg/ml", "cantidad": "15 ml"},
    "2628": {"concentracion": "60 mg/ml", "presentacion": "Suspensión oral"},
    "0429": {"nombre": "SALBUTAMOL", "concentracion": "100 mcg/dosis", "cantidad": "200 dosis"},
    "0439": {"concentracion": "5 mg/ml", "presentacion": "Solución para nebulizador"},
    "0233": {"concentracion": "No aplica (líquido volátil)"},
    "0234": {"concentracion": "No aplica (líquido volátil)"},
    "1224": {"concentracion": "Hidróxido de aluminio 3.7 g + hidróxido de magnesio 4 g por 100 ml", "presentacion": "Suspensión oral"},
    "2188": {"nombre": "BROMURO DE IPRATROPIO Y SALBUTAMOL", "concentracion": "Bromuro de ipratropio 0.5 mg + salbutamol 2.5 mg por ampolleta"},
    "0108": {"concentracion": "25 g/100 g", "presentacion": "Pasta", "cantidad": "30 g"},
    "3616": {"concentracion": "NaCl 0.6 g + KCl 0.03 g + CaCl₂ 0.02 g + lactato de sodio 0.31 g por 100 ml", "presentacion": "Solución inyectable"},
    "3615": {"concentracion": "NaCl 0.6 g + KCl 0.03 g + CaCl₂ 0.02 g + lactato de sodio 0.31 g por 100 ml", "presentacion": "Solución inyectable"},
    "3610": {"concentracion": "0.9%", "presentacion": "Solución inyectable"},
    "3609": {"concentracion": "0.9%", "presentacion": "Solución inyectable"},
    "3608": {"concentracion": "0.9%", "presentacion": "Solución inyectable"},
    "3627": {"concentracion": "0.9%", "presentacion": "Solución inyectable"},
    "3626": {"concentracion": "0.9%", "presentacion": "Solución inyectable"},
    "3613": {"concentracion": "NaCl 0.9% + glucosa 5%", "presentacion": "Solución inyectable"},
    "3612": {"concentracion": "NaCl 0.9% + glucosa 5%", "presentacion": "Solución inyectable"},
    "5720": {"concentracion": "500 mg/50 ml", "presentacion": "Frasco", "cantidad": "50 ml"},
    "5721": {"concentracion": "1 g/100 ml", "presentacion": "Frasco"},
    "1760": {"nombre": "METOTREXATO", "cantidad": "1 frasco ámpula"},
    "1759": {"nombre": "METOTREXATO"},
    "4251": {"cantidad": "1 frasco ámpula"},
    "1937": {"cantidad": "1 frasco ámpula + 10 ml de diluyente"},
}

VERIFIED = {
    "4241", "3432", "2176", "3622", "3623", "4184", "2501", "0472", "0473",
    "2622", "2623", "7033", "5720", "5721", "0104", "0106", "0101", "0103",
    "1006", "1206", "1241", "1242", "1243", "5941", "5943", "5944", "3407",
    "2626", "2628", "1937", "0429", "0439", "0233", "0234", "4308.01", "1759",
    "1760", "6129", "6130", "1224", "5165", "2188", "3422", "5501", "1973",
    "4251", "2144", "3616", "3615", "3610", "3609", "3608", "3627", "3626",
    "3613", "3612", "1207",
}

NOTES = {
    "1207": "Clave corregida de 1007 a 1207 según el compendio oficial (hioscina 20 mg/1 ml). El documento original usaba 1007; se conserva el dato original para auditoría.",
    "0108": "Clave conservada del documento (0108). El compendio oficial ubica óxido de zinc 25 g/100 g en la clave 0804; 0108 corresponde a metamizol. Requiere revisión humana antes de usarla como clave oficial.",
    "0103": "Concentración corregida de 500 mg a 300 mg según el compendio oficial.",
    "1206": "Cantidad corregida de 20 a 10 tabletas según el compendio oficial.",
    "5720": "Presentación y cantidad corregidas a frasco de 50 ml según el compendio; el documento indicaba 500 ml.",
    "5721": "Presentación ajustada a frasco de 100 ml según el compendio; el documento indicaba ampula.",
    "0429": "Cantidad completada con el compendio: 200 dosis. Nombre normalizado a SALBUTAMOL.",
    "1759": "Nombre corregido a METOTREXATO según el compendio oficial.",
    "1760": "Nombre corregido a METOTREXATO según el compendio oficial.",
    "2188": "Nombre corregido a IPRATROPIO según el compendio oficial.",
    "1098": "No se localizó en el Compendio V23092026; concentración pendiente de una fuente oficial.",
    "0022": "No se localizó en el Compendio V23092026; concentración pendiente de una fuente oficial.",
    "2714": "No se localizó en el Compendio V23092026; concentración pendiente de una fuente oficial.",
    "1706": "No figura en el Compendio V23092026; datos completos según el documento, clave pendiente de validación oficial.",
    "1711": "No figura en el Compendio V23092026; datos completos según el documento, clave pendiente de validación oficial.",
}

for row in rows:
    source_key = row["clave"]
    row.update(OVERRIDES.get(source_key, {}))
    key = KEY_REMAP.get(source_key, source_key)
    if key != source_key:
        row["clave"] = key
    if key == "0108":
        row["fuente"] = "Compendio de Medicamentos V23092026 (coincidencia por nombre)"
        row["verificado"] = False
    elif key in VERIFIED:
        row["fuente"] = "Compendio de Medicamentos V23092026 (documento proporcionado)"
        row["verificado"] = True
    else:
        row["fuente"] = "CLAVES DE COMERCIALIZADORA ASERCA (documento proporcionado)"
        row["verificado"] = False
    row["fuenteUrl"] = ""
    row["notaDatos"] = NOTES.get(key, "")

OUT.write_text(json.dumps(rows, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
missing = [r for r in rows if not r["concentracion"]]
conflicts = [r for r in rows if r["notaDatos"] and not r["verificado"]]
print(f"{len(rows)} registros -> {OUT}")
print("sin concentración:", [(r['clave'], r['nombre']) for r in missing])
print("sin verificar:", [(r['clave'], r['nombre']) for r in rows if not r['verificado']])

"""Extrae la tabla del documento fuente a JSON, sin alterar los valores.
Uso: python scripts/extract_source.py
"""
import json
import re
import unicodedata
from pathlib import Path

import docx

ROOT = Path(__file__).resolve().parents[1]
DOCX = ROOT / "data" / "fuente" / "CLAVES DE COMERCIALIZADORA ASERCA.docx"
OUT = ROOT / "data" / "fuente" / "registros.json"


def clean(value: str) -> str:
    value = value.replace("\u00a0", " ")
    value = unicodedata.normalize("NFC", value)
    return re.sub(r"\s+", " ", value).strip()


document = docx.Document(DOCX)
table = document.tables[0]
rows = []
for index, row in enumerate(table.rows[1:], start=1):
    cells = [clean(cell.text) for cell in row.cells]
    if not any(cells):
        continue
    clave, nombre, presentacion = (cells + ["", "", ""])[:3]
    rows.append(
        {
            "fila": index,
            "clave": clave,
            "nombre": nombre,
            "presentacionOriginal": presentacion,
        }
    )

OUT.write_text(json.dumps(rows, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"{len(rows)} registros -> {OUT}")

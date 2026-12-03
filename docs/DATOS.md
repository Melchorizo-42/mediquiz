# Auditoría del catálogo

Fecha de revisión: 2026-12-02  
Fuente base: `data/fuente/CLAVES DE COMERCIALIZADORA ASERCA.docx` (63 filas)  
Fuente de contraste: `COMPENDIO_MEDICAMENTOS_V23092026.xlsm`, hoja `Claves Totales  ` (106,880 filas)

## Resumen

| Métrica | Valor |
|---|---:|
| Registros del documento | 63 |
| Claves finales | 63 (una reclasificada: 1007 → 1207) |
| Registros verificados contra el compendio | 57 |
| Registros sin verificar | 6 |
| Registros con concentración válida para preguntas | 58 |
| Registros con concentración “No aplica” | 2 |
| Registros sin concentración localizada | 3 |
| Registros con nota de revisión | 15 |

La app **no inventa** concentraciones ni presentaciones. Los registros sin dato quedan marcados y no se usan para preguntas de concentración. La única clave reclasificada es `1007 → 1207` (hioscina), con nota de auditoría; el resto se conservó como texto.

## Cómo se cruzó

1. Se normalizaron nombres y claves del compendio (sin acentos, mayúsculas, espacios colapsados).
2. Se buscó cada registro por clave de 4 dígitos y, cuando la clave no coincidía, por nombre + presentación.
3. Se revisaron manualmente composición, forma farmacéutica y envase.
4. Se aplicaron solo correcciones sustentadas por el compendio.
5. Las dudas se guardaron en `nota_datos`; no se marcaron como verificadas.

El script reproducible es `scripts/enrich_catalog.py`; genera `data/catalogo-verificado.json`.

## Correcciones aplicadas

| Clave | Antes (documento) | Después (compendio) | Motivo |
|---|---|---|---|
| `0103` | Ácido acetilsalicílico 500 mg | 300 mg | El compendio indica 300 mg por tableta soluble/efervescente. |
| `1206` | 20 tabletas | 10 tabletas | El compendio indica envase con 10. |
| `5720` | Ampolleta 500 ml | Frasco 50 ml | El compendio indica 500 mg/50 ml en frasco. |
| `5721` | Ampolleta 100 ml | Frasco 100 ml | El compendio indica frasco de 100 ml. |
| `0429` | Sin cantidad | 200 dosis | El compendio indica inhalador con 200 dosis de 100 µg. |
| `1007` | HIOSCINA amp 1 ml | Clave `1207` | Reclasificación explícita a la clave oficial; se conserva la clave original en la nota. |
| `1759`, `1760` | METROTEXATO | METOTREXATO | Corrección ortográfica del nombre oficial. |
| `2188` | IPATROPIO | IPRATROPIO | Corrección ortográfica del nombre oficial. |

Además se completaron (o se clasificaron como “No aplica”) las concentraciones que faltaban en 28 registros: por ejemplo dexametasona 8 mg, metoclopramida 4 mg/ml, ibuprofeno 20 mg/ml, cloruro de sodio 0.9%, Hartmann, electrolitos orales y soluciones glucosadas. El detalle campo por campo está en `data/catalogo-verificado.json`.

## Clave corregida

`1007` (HIOSCINA 20 mg/1 ml) se reclasificó a **`1207`**, que es la clave oficial del compendio. El documento original queda registrado en `notaDatos` y en la clave anterior de la nota. La app ya usa `1207` en el catálogo, las preguntas y los juegos.

## Conflicto pendiente

`0108` (ÓXIDO DE ZINC 25 g/100 g) **no se cambió**. El compendio oficial lo ubica en `0804`; `0108` corresponde a metamizol. Queda sin verificar, con una advertencia y una nota de auditoría visibles en la ficha.

| Clave del documento | Producto | Clave oficial según compendio | Observación |
|---|---|---|---|
| `0108` | ÓXIDO DE ZINC 25 g/100 g | `0804` | `0108` corresponde a metamizol en el compendio. |

## Registros sin concentración

| Clave | Producto | Situación |
|---|---|---|
| `1098` | VITAMINAS A, C Y D, gotero 15 ml | No aparece en el compendio; falta la concentración del producto específico. |
| `0022` | CASEINATO DE CALCIO, polvo 100 g | No aparece en el compendio; es un suplemento, no una concentración farmacológica estándar. |
| `2714` | COMPLEJO B, tabletas 30 | No aparece en el compendio; el documento solo dice “MG” sin cantidad. |

No se deben completar con valores genéricos: la concentración depende de la marca y la formulación.

## Registros completos pero no verificados

`1706` y `1711` (ácido fólico 5 mg y 0.4 mg) tienen todos sus campos según el documento, pero no se localizaron en el compendio. Se conservan completos y sin marca de verificación.

## Concentración “No aplica”

`0233` (sevoflurano) y `0234` (desflurano) son líquidos volátiles para inhalación. No tienen una concentración en el sentido de las soluciones; se guarda “No aplica (líquido volátil)” y se excluyen de las preguntas de concentración.

## Cómo revisar en la app

1. Abre **Catálogo** y busca por clave o nombre.
2. Los registros con nota muestran una advertencia en la ficha.
3. La ficha muestra fuente, referencia, estado de verificación y la nota de auditoría.
4. Para corregir el catálogo, edita `data/catalogo-verificado.json`, añade la fuente oficial y abre un Pull Request; las pruebas de CI validan el conteo y las claves.
5. No marques un registro como verificado sin una fuente comprobable.

## Limitaciones

- El compendio es un archivo entregado por el usuario; no se consultó una API oficial en vivo.
- La coincidencia por nombre puede fallar con medicamentos homónimos; por eso las correcciones se revisaron una a una.
- La clave `0108` sigue siendo un riesgo de estudio hasta que se decida migrarla a `0804`.
- Este catálogo es material de estudio, no una base clínica certificada.

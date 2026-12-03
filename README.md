# MEDIQUIZ

**Aprende. Practica. Memoriza. Domina.**

Aplicación web privada (por invitación) para memorizar claves de medicamentos de 4 dígitos, su nombre, concentración, presentación y cantidad. Incluye catálogo, importación revisable, flashcards con repetición espaciada, quiz estándar y experto, reto diario, contrarreloj, cinco juegos, estadísticas, insignias y comunidad.

> Material exclusivamente de estudio y consulta. No sustituye guías clínicas, prescripciones ni la valoración de un profesional de la salud.

---

## 1. Inicio rápido

Requisitos: **Node.js 24 recomendado**. La app usa **PostgreSQL**: Neon en producción y **PGlite** (PostgreSQL embebido) para desarrollo local sin instalar nada. Funciona en Windows, macOS y Linux.

```bash
npm install
npm run setup
npm run dev
```

Abre **http://127.0.0.1:5173**. La API corre en `http://127.0.0.1:8787`.

`npm run setup`:

- crea `.env` con una contraseña aleatoria de administrador si no existe;
- inicializa PostgreSQL/PGlite y crea las tablas;
- carga las **63 claves** del documento proporcionado, enriquecidas contra el compendio;
- crea el administrador y una invitación inicial;
- imprime las credenciales y el código de invitación en la terminal.

### Base de datos

- **Desarrollo local:** sin `DATABASE_URL`, se usa PGlite en `data/pglite` (por defecto). Es PostgreSQL real compilado a WebAssembly, con archivos persistentes.
- **Producción / Neon:** define `DATABASE_URL` con la cadena de conexión de Neon. La app usa `pg` y SSL.
- **Migrar la base SQLite anterior:**

```bash
# Con PGlite local
npm run migrate:sqlite

# O contra Neon
DATABASE_URL="postgresql://..." npm run migrate:sqlite
```

El migrador no borra datos del destino. Está pensado para ejecutarse una vez sobre una base PostgreSQL vacía; usa `ON CONFLICT DO NOTHING` y conserva usuarios, invitaciones, catálogo, progreso, intentos, sesiones e historial.

Producción local:

```bash
npm run build
npm start
```

Abre **http://127.0.0.1:8787**. El servidor sirve la SPA compilada y la API desde el mismo origen.

> `.env` contiene la contraseña del administrador. No lo compartas ni lo subas a un repositorio. Puedes cambiarla desde **Mi perfil → Seguridad**.

### Abrir en el celular (misma Wi-Fi)

1. En `.env`, usa `HOST=0.0.0.0` (la entrega ya viene así). Reinicia con `npm start`.
2. Obtén la IP local:
   - Windows: `ipconfig` → “Dirección IPv4” del adaptador Wi-Fi.
   - macOS/Linux: `ipconfig getifaddr en0` o `hostname -I`.
3. Conéctate a la **misma red Wi-Fi** y abre `http://IP-DE-LA-COMPUTADORA:8787`.
4. Si Windows bloquea la conexión, permite **Node.js** en el firewall para redes privadas o crea una regla de entrada TCP para el puerto `8787`.
5. En Android/Chrome puedes usar “Instalar aplicación”; en iPhone/Safari, “Compartir → Añadir a pantalla de inicio”.

La app funciona por HTTP en la red local. La instalación PWA completa y el modo offline requieren HTTPS (o `localhost`). Para usarla fuera de casa hace falta publicarla con HTTPS; ver **Despliegue**.

### Con pnpm

```bash
pnpm install
pnpm setup
pnpm dev
```

El proyecto incluye `pnpm-workspace.yaml` con `nodeLinker: hoisted` para evitar problemas de enlaces en Windows.

---

## 2. Qué está implementado

| Área | Estado |
|---|---|
| Catálogo con búsqueda por clave, nombre y concentración | ✅ Funcional |
| Ficha con clave, medicamento, concentración y presentación/cantidad | ✅ Funcional |
| Importación PDF, DOCX, XLSX, XLS, CSV y TXT con vista previa | ✅ Funcional |
| Detección de claves duplicadas, existentes e incompletas | ✅ Funcional |
| Edición manual antes de confirmar; nada se importa solo | ✅ Funcional |
| Auditoría de fuente original + URL de verificación + nota de revisión | ✅ Funcional |
| Flashcards estándar: clave ↔ producto completo | ✅ Funcional |
| Flashcards expertas: clave → presentación/cantidad o concentración | ✅ Funcional |
| Repetición espaciada (SM-2 simplificado) | ✅ Funcional |
| Quiz estándar: clave ↔ producto con presentación y cantidad | ✅ Funcional |
| Quiz experto: solo presentación/cantidad o concentración | ✅ Funcional |
| Reto diario determinista, una vez al día | ✅ Funcional |
| Contrarreloj de 60 segundos con récord | ✅ Funcional |
| Memorama de 6 parejas | ✅ Funcional |
| Relacionar parejas | ✅ Funcional |
| Detecta el error | ✅ Funcional |
| Medicamento misterioso | ✅ Funcional |
| Supervivencia con 3 vidas | ✅ Funcional |
| Estadísticas, errores, racha, tiempo y evolución | ✅ Funcional |
| XP, niveles e insignias automáticas | ✅ Funcional |
| Comunidad: ranking semanal/histórico y desafío | ✅ Funcional |
| Invitaciones, roles admin/usuario, contraseñas | ✅ Funcional |
| PWA instalable (manifest, service worker, iconos) | ✅ Funcional |
| Despliegue en GitHub/cloud | ⏳ Pendiente de credenciales del usuario |

No hay botones decorativos. Todos los juegos listados abren una pantalla funcional y registran intentos, XP y progreso.

---

## 3. Modo estándar y modo experto

La pregunta estándar **nunca** pide solo presentación o concentración sin producto:

- **Producto → clave:** se muestra `NOMBRE · concentración · presentación · cantidad` y se pregunta la clave.
- **Clave → producto:** se muestra la clave y se pregunta el producto completo, con presentación y cantidad.

El **Modo experto** es un apartado separado (`/experto`). Ahí la pregunta parte de la clave y pide solo:

- presentación y cantidad; o
- concentración.

Las preguntas de concentración solo usan registros con concentración válida. Los datos pendientes o “No aplica” no se convierten en opciones ambiguas.

---

## 4. Catálogo y datos

El catálogo parte de `data/fuente/CLAVES DE COMERCIALIZADORA ASERCA.docx` (63 filas) y se contrastó con `COMPENDIO_MEDICAMENTOS_V23092026.xlsm`.

- Las claves se conservan como **texto**, incluida `4308.01`. Solo se reclasificó `1007 → 1207` con nota de auditoría; las demás se mantuvieron.
- **63 registros** en total.
- **57 registros verificados** contra el compendio.
- **58 registros** con concentración válida para preguntas.
- **3 registros** sin concentración localizada (no se inventó): `1098`, `0022`, `2714`.
- **2 registros** con concentración “No aplica” por ser líquidos volátiles: `0233`, `0234`.
- **6 registros sin verificar**: los 3 pendientes, los 2 ácidos fólicos que no aparecen en el compendio y el conflicto de clave `0108`.

### Correcciones aplicadas

| Clave | Corrección |
|---|---|
| `0103` | Concentración 500 mg → 300 mg |
| `1206` | Cantidad 20 → 10 tabletas |
| `5720` | Ampolleta 500 ml → frasco 50 ml |
| `5721` | Ampolleta → frasco de 100 ml |
| `0429` | Cantidad completada: 200 dosis |
| `1007` → `1207` | Clave de hioscina 20 mg/1 ml corregida a la clave oficial 1207 |
| `1759`, `1760` | Nombre corregido a METOTREXATO |
| `2188` | Nombre corregido a IPRATROPIO |

### Clave corregida y conflicto pendiente

| Clave original | Clave actual | Producto | Observación |
|---|---|---|---|
| `1007` | `1207` | HIOSCINA 20 mg/1 ml | Corregida según el compendio; el cambio quedó registrado con la clave original. |
| `0108` | `0108` (sin cambiar) | ÓXIDO DE ZINC 25 g/100 g | El compendio oficial ubica óxido de zinc en `0804`; `0108` corresponde a metamizol. Se conservó y se marcó con advertencia. |

No se cambió ninguna clave de forma silenciosa. La reclasificación `1007 → 1207` es explícita y auditable; el detalle completo está en [docs/DATOS.md](docs/DATOS.md).

### Enriquecimiento reproducible

```bash
python scripts/enrich_catalog.py
```

Genera `data/catalogo-verificado.json` a partir de `data/catalogo-inicial.json`, aplica las correcciones revisadas y deja las notas de auditoría. `npm run setup` usa ese archivo si existe.

### Flujo de revisión en administración

**Administración → Catálogo** permite editar, registrar fuente/URL, marcar verificado y escribir una **nota de revisión** visible solo para administración. Si se cambia un dato después, la verificación se retira automáticamente.

Fuentes de referencia:

- Secretaría de Salud: https://www.gob.mx/salud
- Diario Oficial de la Federación: https://www.dof.gob.mx
- Búsqueda de catálogo oficial: https://www.gob.mx/buscar?q=cuadro%20basico%20medicamentos

---

## 5. Importar un documento

1. Entra como administrador → **Administración → Importar**.
2. Selecciona PDF, DOCX, XLSX, XLS, CSV o TXT.
3. Revisa la vista previa: nuevas, existentes, incompletas y errores.
4. Edita lo necesario y confirma.

Formatos aceptados: columnas `clave`, `nombre`, `concentracion`, `presentacion`, `cantidad`; también detecta tablas con encabezados alternativos. Las claves se normalizan como texto para no perder ceros iniciales.

---

## 6. Comandos

```bash
npm run dev        # Vite + API con recarga
npm run setup      # crea .env, esquema PostgreSQL, catálogo, admin e invitación
npm run migrate:sqlite  # migra la base SQLite anterior a PostgreSQL/PGlite
npm run build      # typecheck + servidor + SPA
npm start          # servidor de producción
npm test           # pruebas unitarias
npm run test:api   # integración aislada con PGlite
npm run test:api:external  # integración contra un servidor ya iniciado
```

Resultado actual: **12 pruebas unitarias** y **113 verificaciones de API** correctas.

---

## 7. Estructura

```text
server/            API Express, PostgreSQL/PGlite, SRS, quiz, juegos, importación
src/               SPA React + TypeScript
  pages/           catálogo, quiz, flashcards, estadísticas, admin, juegos
  pages/games/     memorama, parejas, detecta, misterioso, supervivencia
  components/      UI compartida
data/              catálogo fuente, catálogo verificado y PGlite local
public/            PWA, iconos, manifest, service worker
scripts/           utilidades de datos, migración PostgreSQL, pruebas y capturas
docs/              arquitectura, datos y capturas
```

Documentación: [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md) · [docs/DATOS.md](docs/DATOS.md) · [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md).

---

## 8. Seguridad y privacidad

- Registro solo por invitación.
- Contraseñas con `scrypt` y sal aleatoria.
- Sesiones opacas en base de datos; cookie `HttpOnly`.
- Roles `admin` y `user`; el rol se comprueba en el servidor.
- Límite de intentos de acceso.
- Importación transaccional con vista previa.
- `.env`, bases de datos y archivos temporales excluidos de Git.
- El servicio no es un expediente clínico ni sustituye la valoración profesional.

---

## 9. Despliegue

La app está lista para **Render Free + Neon PostgreSQL**. Neon conserva los datos; Render ejecuta el contenedor sin disco persistente.

1. Crea un proyecto gratuito en **https://neon.tech**.
2. Copia la cadena de conexión **pooled** de Neon (incluye `sslmode=require`).
3. En Render: **New → Blueprint** y selecciona `Melchorizo-42/mediquiz`.
4. Configura las variables:
   - `DATABASE_URL`: conexión de Neon.
   - `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`.
   - `APP_URL`: URL HTTPS de Render.
5. Deploy. El arranque crea el esquema y siembra el catálogo **solo si la base está vacía**.

No se necesita tarjeta para Render Free; el servicio se duerme por inactividad y se despierta con la primera visita. Neon conserva usuarios, invitaciones y progreso.

Guía completa: [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md). Incluye Dockerfile, `docker-compose.yml`, `render.yaml`, variables y migración desde SQLite.

---

## 10. Capturas

Las capturas de escritorio y móvil están en `docs/capturas/`. Las nuevas pantallas de Modo experto y juegos se pueden regenerar con los scripts de verificación del proyecto.

---

## Licencia y uso

Proyecto privado de estudio. Los datos de medicamentos provienen de los documentos proporcionados y del compendio; no se inventaron concentraciones ni presentaciones. Verifica siempre contra la fuente oficial vigente antes de usar una clave en un contexto real.

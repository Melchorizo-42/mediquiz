# MEDIQUIZ

Aplicación educativa para memorizar las claves de medicamentos de la Secretaría de Salud.

**Versión estática para GitHub Pages:** sin registro, sin contraseñas, sin servidor y sin base de datos. Todo el progreso se guarda en el navegador.

- Aplicación: https://melchorizo-42.github.io/mediquiz/
- Repositorio: https://github.com/Melchorizo-42/mediquiz
- Rama de conversión: `static-pages`

## Funciones

- Catálogo de 63 registros con buscador por clave y nombre, filtros, orden y paginación.
- Fichas con concentración, presentación, cantidad, fuente, referencia, estado de verificación y advertencias.
- Modo estándar: clave ↔ producto completo.
- Modo experto: presentación, cantidad y concentración a partir de la clave.
- Flashcards con repetición espaciada (SRS).
- Quiz, reto diario, contrarreloj y supervivencia.
- Memorama, relacionar parejas, detecta el error y medicamento misterioso.
- XP, niveles, insignias, rachas, estadísticas, errores y récords personales.
- Sonido, animaciones, PWA e instalación en el dispositivo.
- Progreso independiente por navegador, con exportación e importación JSON.

No hay cuentas ni sincronización entre dispositivos. No se simula una comunidad ni un ranking global.

## Catálogo

La fuente única es [`data/catalogo-verificado.json`](data/catalogo-verificado.json). Se importa durante la compilación; no se duplica manualmente.

- 63 registros.
- 57 marcados como verificados.
- 6 pendientes de verificación.
- `1207` presente y verificado.
- `1007` ausente del catálogo verificado.
- `0108` conservado con su advertencia.
- `4308.01` conservado con su formato original.
- Las claves se conservan como texto para no perder ceros iniciales.

Las pruebas de integridad verifican estos puntos en cada ejecución.

## Desarrollo local

Requiere Node.js 22.5 o superior y pnpm.

```bash
pnpm install
pnpm dev
```

La aplicación se abre en:

```text
http://127.0.0.1:5173/mediquiz/
```

El `base` de Vite es `/mediquiz/` para reproducir GitHub Pages. Para desarrollo en la raíz se puede usar `VITE_BASE_PATH=/`.

Compilación y vista previa:

```bash
pnpm build:static
pnpm preview
```

## Pruebas

```bash
pnpm test
pnpm build:static
```

Cubren:

- integridad de los 63 registros;
- claves conocidas y advertencias;
- buscador;
- SRS;
- generador de preguntas;
- reto diario determinista;
- XP, estadísticas e insignias;
- exportación e importación;
- API local sin red;
- ausencia de `fetch` o `XMLHttpRequest` en el código de la aplicación.

## Progreso local

El estado se guarda en `localStorage` bajo la clave `mediquiz:local:v1` y está versionado. Incluye tarjetas, intentos recientes, actividad diaria, errores, XP, insignias, récords y resultados diarios.

Desde **Ajustes** se puede:

- exportar todo el progreso como JSON;
- importar un respaldo validado;
- borrar los datos locales con confirmación.

El historial de intentos se limita para evitar crecimiento indefinido; los contadores acumulados se conservan.

## GitHub Pages

El flujo [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) compila y publica automáticamente al actualizar `main`.

1. Fusiona el Pull Request de `static-pages` hacia `main` cuando esté revisado.
2. En GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Ejecuta el workflow **Deploy GitHub Pages** o espera el push a `main`.
4. Abre `https://melchorizo-42.github.io/mediquiz/`.

El workflow usa Node 24, pnpm 12.25.1 y `VITE_BASE_PATH=/mediquiz/`. No usa secretos ni servicios de pago.

Guía detallada: [`docs/DESPLIEGUE.md`](docs/DESPLIEGUE.md).

## PWA y uso sin conexión

La aplicación incluye manifest, iconos y service worker. Después de la primera carga con conexión, el shell queda cacheado y las secciones principales funcionan sin internet. El progreso se guarda localmente.

## Estructura

```text
data/catalogo-verificado.json   Fuente única del catálogo
src/lib/catalog.ts              Importación y normalización del catálogo
src/lib/                        Progreso, SRS, quiz, API local, niveles e insignias
src/pages/                      Pantallas públicas
src/components/                 Diseño y componentes
public/                         PWA, manifest, iconos y página offline
tests/                          Pruebas estáticas y de integridad
.github/workflows/              CI y despliegue de GitHub Pages
```

## Backend legado

Los archivos de `server/`, las bases de datos locales y la documentación histórica se conservan en la rama original como respaldo. **La aplicación de `static-pages` no importa Express, PostgreSQL, PGlite ni módulos del servidor.**

## Aviso

MEDIQUIZ es material de estudio y consulta. No sustituye guías clínicas, prescripciones ni la valoración de un profesional de la salud.

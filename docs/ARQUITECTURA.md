# Arquitectura estática de MEDIQUIZ

## Objetivo

MEDIQUIZ es una SPA de React + Vite que se publica como archivos estáticos en GitHub Pages. No hay servidor, autenticación, base de datos ni llamadas de red para obtener datos.

## Flujo

```text
data/catalogo-verificado.json
        │ import en build-time
        ▼
src/lib/catalog.ts
        │
        ├── src/lib/progress.ts     estado local versionado
        ├── src/lib/srs.ts          repetición espaciada
        ├── src/lib/quiz.ts         generador de preguntas
        ├── src/lib/badges.ts       insignias y métricas
        └── src/pages/*             interfaz
                │
                ▼
        Vite build → dist/
                │
                ▼
        GitHub Actions → GitHub Pages
```

## Capas

- **Datos**: `data/catalogo-verificado.json` es la única fuente. Se importa directamente; las pruebas validan 63 registros, claves únicas y los casos auditados.
- **Dominio**: `src/lib/catalog.ts`, `progress.ts`, `srs.ts`, `quiz.ts`, `badges.ts`, `level.ts` y `time.ts` no dependen de React ni del servidor.
- **Adaptador local**: `src/lib/api.ts` implementa las rutas que usan las pantallas (`/api/...`) contra el estado local. No contiene `fetch` ni XHR; es un enrutador interno para conservar la interfaz existente sin backend.
- **Interfaz**: React Router con `HashRouter`, páginas y componentes existentes.
- **Persistencia**: `localStorage` con esquema `version: 1`.

## Estado local

```ts
{
  version: 1,
  createdAt,
  profile: { name },
  cards: { [clave]: CardState },
  attempts: AttemptRecord[],
  daily: { [YYYY-MM-DD]: { seconds, reviews, correct, total, xp } },
  errors: { [clave]: { count, lastAt } },
  lifetime: { attempts, correct, distinct, xp, perfectQuiz, bestTimeAttack, dailyResults },
  badges: { [badgeId]: earnedAt },
  dailyResults: { [YYYY-MM-DD]: QuizResult },
  games: { [game]: { best, plays } },
  settings: { sound }
}
```

- Los medicamentos se identifican por **`clave`**, nunca por el índice del arreglo.
- `sanitize` valida y repara datos al cargar; si el JSON es inválido se conserva una copia corrupta y se inicia un estado seguro.
- La importación valida versión, estructura, tarjetas y contadores antes de reemplazar el estado.
- El historial reciente se limita a 1,000 intentos; las métricas acumuladas viven en `lifetime` y `daily`.
- Exportar e importar permite mover el progreso entre navegadores; no existe sincronización automática.

## Juegos y aprendizaje

- **SRS**: `applyGrade` implementa tres calificaciones y dominio a los 7 días con 3 repeticiones.
- **Quiz**: genera preguntas estándar y expertas a partir del catálogo local; el reto diario usa una semilla derivada de la fecha de México.
- **Flashcards**: el mazo se construye localmente según vencimiento, errores, claves nuevas o catálogo completo.
- **Juegos**: memorama, parejas, detecta y misterioso conservan su mecánica; contrarreloj y supervivencia consumen el mismo generador local.
- **XP, niveles, insignias y estadísticas**: se calculan con el estado local. Los récords y rankings globales se sustituyen por récords personales.

## Rutas

`HashRouter` evita depender de reescrituras del servidor:

```text
https://melchorizo-42.github.io/mediquiz/#/catalogo
https://melchorizo-42.github.io/mediquiz/#/quiz
https://melchorizo-42.github.io/mediquiz/#/estadisticas
```

## PWA

- `manifest.webmanifest` usa rutas relativas y `start_url: "./"`.
- `sw.js` calcula su alcance desde su propia ubicación y cachea el shell.
- `main.tsx` registra el service worker con `import.meta.env.BASE_URL`.
- La app funciona sin conexión después de la primera carga.

## Privacidad

No se envían datos personales ni de progreso. El catálogo es público. El progreso queda en el navegador y puede exportarse o borrarse desde Ajustes.

## Verificación

- `pnpm test`: integridad, buscador, SRS, quiz, XP, exportación/importación, API local sin red y ausencia de `fetch`.
- `pnpm build:static`: typecheck + build de Vite.
- Pruebas manuales de rutas, juegos, PWA offline y diseño.

# Arquitectura de MEDIQUIZ

## 1. Decisiones

| Necesidad | Decisión | Motivo |
|---|---|---|
| App privada por invitación | Sesiones opacas en BD + cookie HttpOnly + roles | Simple, seguro y sin proveedor externo |
| Datos compartidos | SQLite en el servidor (`node:sqlite`) | Cero costo, transacciones ACID, respaldo por archivo |
| Frontend moderno | React 19 + TypeScript + Vite | Componentes, tipado y build rápido |
| Una sola URL de producción | Express sirve `dist/` y `/api` | Menos infraestructura y sin CORS |
| Importación revisable | Parseo en memoria → vista previa → commit transaccional | Evita cargas automáticas dudosas |
| Integridad de puntajes | Preguntas y respuestas correctas viven en el servidor | El cliente no puede alterar el resultado |
| PWA | Manifest + service worker propio | Offline shell e instalación sin dependencias |

No se usa ORM ni servicio de autenticación. El esquema es explícito y las consultas están en módulos de dominio.

## 2. Modelo de datos

```
users 1───n sessions
users 1───n card_states n───1 medications
users 1───n attempts n───1 medications
users 1───n daily_activity
users 1───n quiz_sessions
users 1───n daily_results
users 1───n game_results
users 1───n user_badges
users 1───n invites (created_by)
```

| Tabla | Campos principales | Propósito |
|---|---|---|
| `users` | id, email único, name, password_hash, role, xp, created_at | Cuenta y rol |
| `sessions` | id, user_id, token_hash, expires_at | Sesión revocable |
| `invites` | code, max_uses, uses, expires_at, revoked | Acceso privado |
| `medications` | clave TEXT única, nombre, concentracion, presentacion, cantidad, presentacion_original, fuente, fuente_url, verificado, nota_datos | Catálogo |
| `card_states` | user_id, medication_id, ease, interval_days, reps, lapses, due_at | SRS por usuario |
| `attempts` | user_id, medication_id, mode, question_type, correct, response_ms, day | Historial y estadísticas |
| `daily_activity` | user_id, day, seconds, reviews, correct, total, xp | Rachas, tiempo y ranking |
| `quiz_sessions` | id, mode, payload JSON, answers JSON, score, xp, completed_at | Quiz, diario, contrarreloj y supervivencia |
| `daily_results` | user_id, day, session_id, score, total, xp | Un reto diario por día |
| `game_results` | id, user_id, game, score, total, seconds, xp, completed_at, day | Partidas y récords |
| `user_badges` | user_id, badge_id, earned_at | Insignias permanentes |
| `imports` | filename, kind, total, created, updated, skipped | Auditoría de importaciones |

La clave es **TEXT** en todas las capas (SQLite, JSON, formularios). Nunca se convierte a número; `0104` y `4308.01` se conservan.

### Propiedades de integridad

- `medications.clave` es `UNIQUE` y se valida como texto numérico.
- Eliminar un medicamento borra su progreso (`ON DELETE CASCADE`); la UI lo advierte.
- Las sesiones expiran; las respuestas se validan contra la sesión del usuario.
- Un `daily_results` único por `(user_id, day)` impide repetir el reto.
- XP se guarda en `users` y en `daily_activity` para ranking semanal sin recalcular todo.
- El tiempo de estudio se acumula en latidos de 20 s solo con la pestaña visible.
- `nota_datos` es metadato de auditoría; no se muestra en la ficha pública, solo en administración.

## 3. Autenticación y autorización

- Contraseñas: `scrypt` (N=16384, r=8, p=1), sal aleatoria de 16 bytes.
- Sesión: token aleatorio de 32 bytes; en BD se guarda SHA-256; cookie `mq_session` HttpOnly, SameSite=Lax, 30 días.
- Roles: `admin` / `user`. Middleware `requireAuth` y `requireAdmin`.
- Validación de origen para mutaciones (protección CSRF complementaria a SameSite).
- Límites de intentos en login/registro/invitaciones.
- El registro exige un código válido y descuenta el uso dentro de una transacción.
- El usuario solo puede modificar su nombre/contraseña; no puede tocar datos de otros.

## 4. Repetición espaciada

Calificaciones del usuario:

1. **No lo recuerdo** → vuelve en 10 minutos, se incrementan lapsos, ease baja.
2. **Lo estoy aprendiendo** → intervalo corto (1 día o 1.2× el anterior).
3. **Lo recuerdo perfectamente** → 1 → 3 → 7 → 16 → 35… días según ease (máx. 365).

La tarjeta se considera **dominada** cuando `interval_days >= 7` y `reps >= 3`. Las respuestas de quiz y juegos también actualizan el SRS: correcta como “aprendiendo”, incorrecta como “no lo recuerdo”, para que el error vuelva pronto.

Fuentes de selección del mazo:

- `smart`: vencidas + errores + nuevas + resto;
- `due`: solo vencidas;
- `weak`: medicamentos con más fallos;
- `nuevo`: sin estado;
- `todos`: aleatorio.

Modos de tarjeta:

- `clave`: clave → producto completo.
- `producto`: producto completo → clave.
- `mixto`: alterna los dos anteriores.
- `experto_presentacion`: clave → presentación y cantidad.
- `experto_concentracion`: clave → concentración.
- `experto_mixto`: alterna los dos expertos.

## 5. Generación de preguntas

### Quiz estándar (10 preguntas)

1. `producto_clave`: se muestra `nombre · concentración · presentación · cantidad` y se pregunta la clave.
2. `clave_producto`: se muestra la clave y se pregunta el producto completo.

### Quiz experto (10 preguntas)

1. `clave_presentacion`: clave → presentación y cantidad.
2. `clave_concentracion`: clave → concentración.

Reglas contra ambigüedad:

- 4 opciones únicas.
- `producto_clave` y `clave_producto` solo usan descriptores que identifican un único registro.
- Las opciones de producto incluyen presentación y cantidad.
- Las preguntas de concentración excluyen vacíos y “No aplica”.
- No se repite el mismo medicamento dentro de una sesión.
- El cliente nunca recibe `correct` ni la explicación antes de responder.
- El servidor registra el intento y programa el repaso; el cliente no puede alterar el puntaje del quiz.

Reto diario: semilla determinista `mediquiz-daily-YYYY-MM-DD`; mismas 5 preguntas estándar para todo el equipo. Una oportunidad diaria.

Contrarreloj: 30 preguntas estándar, 60 segundos, el servidor rechaza respuestas fuera de tiempo con 5 s de gracia.

Supervivencia: 30 preguntas estándar, sin tiempo; el cliente termina al tercer error y el servidor cierra la sesión.

## 6. Juegos

| Juego | Lógica | Registro |
|---|---|---|
| Memorama | 6 parejas clave/producto; se voltean cartas | +8 XP por pareja; intento correcto |
| Relacionar parejas | 6 claves y 6 productos; unir | +8 XP por acierto; error registrado |
| Detecta el error | 5 rondas de 4 productos con una clave ajena | +8 XP por ronda acertada |
| Medicamento misterioso | 5 rondas con hasta 5 pistas | +8 XP por acierto |
| Supervivencia | 30 preguntas, 3 vidas | Quiz + bono de partida |

`POST /api/games/attempt` registra un intento, actualiza SRS, XP y actividad. `POST /api/games/complete` guarda la partida, otorga bono y calcula el récord. El cliente envía el resultado de cada acción; es una app de estudio privada, no un examen anti-trampa.

## 7. Importación

```
archivo → detección de tipo → extracción de texto / matriz
        → heurísticas de fila → split de presentación
        → validación, duplicados, existentes
        → vista previa editable (cliente)
        → commit transaccional (servidor)
```

- PDF: `pdf-parse` (texto seleccionable).
- DOCX: `mammoth` (texto plano; celdas en líneas separadas).
- XLSX/XLS/CSV: `xlsx`, con `raw:false` para respetar formatos como `0000`.
- TXT: UTF-8 con fallback Latin-1.
- Se detectan columnas por encabezados (`CLAVE`, `MEDICAMENTO`, `CONCENTRACION`, `PRESENTACION`, `CANTIDAD`), o por posición.
- Si el documento no indica un dato, se deja vacío y se marca para revisión; nunca se infiere una concentración.
- Los duplicados dentro del archivo y contra la BD se muestran antes de confirmar.
- El commit rechaza claves repetidas en el payload y registra cada importación.
- Actualizar registros existentes exige una acción explícita; por defecto se omiten.

## 8. API principal

| Método y ruta | Descripción |
|---|---|
| `POST /api/auth/login` | Inicio de sesión |
| `POST /api/auth/register` | Registro con invitación |
| `GET /api/auth/me` | Usuario actual |
| `PATCH /api/auth/profile` | Nombre y contraseña |
| `POST /api/auth/logout` | Cierre de sesión |
| `GET /api/medications` | Catálogo con búsqueda/filtros/paginación |
| `GET /api/medications/:id` | Ficha individual |
| `GET /api/study/deck` | Mazo de flashcards |
| `POST /api/study/review` | Calificación y SRS |
| `POST /api/activity/time` | Tiempo de estudio |
| `POST /api/quiz/start` | Crear quiz / reto / contrarreloj / supervivencia |
| `POST /api/quiz/answer` | Responder y obtener explicación |
| `POST /api/quiz/finish` | Cerrar sesión y obtener revisión |
| `GET /api/quiz/daily-status` | Estado del reto diario |
| `POST /api/games/attempt` | Registrar intento de juego |
| `POST /api/games/complete` | Guardar partida, bono y récord |
| `GET /api/games/bests` | Récords por juego |
| `GET /api/stats` | Panel personal |
| `GET /api/community` | Clasificación y desafío |
| `GET /api/admin/overview` | Métricas generales |
| `GET/POST /api/admin/medications` | CRUD de catálogo |
| `POST /api/admin/import/parse` | Vista previa de documento |
| `POST /api/admin/import/commit` | Confirmar importación |
| `GET/POST/PATCH /api/admin/invites` | Gestión de invitaciones |
| `GET /api/admin/users` | Equipo |
| `GET /api/admin/export.csv` | Respaldo del catálogo |

## 9. Despliegue

### Local / equipo pequeño

```bash
npm run build
npm start
```

`HOST=0.0.0.0`, `PORT=8787`, `DB_PATH=data/mediquiz.db`. Express sirve la SPA y la API. Para LAN, abrir `http://IP:8787`; para HTTPS/PWA completa, usar un proxy inverso o un túnel.

### Cloud

La app usa SQLite local. Para que las invitaciones y el progreso funcionen sin la PC encendida hace falta:

1. un host con **disco persistente** (Render, Railway, Fly.io, VPS), o
2. migrar la capa de datos a Postgres/Turso y desplegar en un servicio serverless.

El repositorio aún no está publicado porque no hay credenciales de GitHub/hosting en la sesión. Ver `README.md` → Despliegue.

## 10. Pruebas

- `npm test`: parser, SRS y utilidades (9 pruebas).
- `npm run test:api`: 112 verificaciones de API sobre una BD aislada; cubre autenticación, catálogo, importación, CRUD, invitaciones, flashcards estándar/expertas, quiz estándar/experto, reto diario, contrarreloj, supervivencia, juegos, estadísticas, comunidad y exportación.
- Verificación visual en escritorio y móvil con capturas en `docs/capturas/`.

## 11. Limitaciones conocidas

- SQLite es un archivo único; no escala a múltiples instancias sin migración.
- Los juegos registran el resultado reportado por el cliente; no son anti-trampa.
- El catálogo proviene de un documento y un compendio entregados; no es una base clínica certificada.
- La clave `0108` sigue en conflicto documentado con el compendio y sin migrar; `1007` ya se corrigió a `1207` con nota de auditoría.
- PWA offline completa requiere HTTPS.

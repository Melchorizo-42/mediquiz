# Despliegue de MEDIQUIZ

## Arquitectura elegida

- **Render Free**: ejecuta la app Node/Express en un contenedor.
- **Neon PostgreSQL**: guarda todos los datos (usuarios, invitaciones, catálogo, progreso, intentos, juegos).
- **GitHub**: origen del código y auto-deploy.
- **Sin disco persistente** en Render: no hace falta, porque la base vive en Neon.
- **PGlite**: PostgreSQL embebido para desarrollo local y pruebas; no se usa en producción si `DATABASE_URL` está definido.

## 1. Crear la base en Neon

1. Entra a **https://neon.tech** y crea una cuenta gratuita.
2. Crea un proyecto, por ejemplo `mediquiz`, en la región más cercana.
3. En **Connection Details**, copia la cadena **pooled** con SSL. Debe verse así:

   `postgresql://usuario:password@ep-xxxx-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require`

4. Guarda esa cadena; será `DATABASE_URL`. No la subas al repositorio.

Neon crea la base vacía. La app crea las tablas y siembra el catálogo en el primer arranque, solo si están vacías.

## 2. Migrar la base SQLite actual (opcional pero recomendado)

Si quieres conservar usuarios, invitaciones y progreso de la base anterior:

```bash
# Desde la carpeta del proyecto
DATABASE_URL="postgresql://...neon.tech/neondb?sslmode=require" npm run migrate:sqlite
```

En PowerShell:

```powershell
$env:DATABASE_URL="postgresql://...neon.tech/neondb?sslmode=require"
npm run migrate:sqlite
```

El migrador:

- lee `DB_PATH` (por defecto `data/mediquiz.db`);
- crea el esquema PostgreSQL si falta;
- copia usuarios, sesiones, invitaciones, medicamentos, tarjetas SRS, intentos, actividad, quiz, resultados diarios, insignias, importaciones y partidas;
- usa `ON CONFLICT DO NOTHING`, así que no borra datos del destino;
- ajusta las secuencias de IDs.

Está pensado para una base destino vacía. Si el destino ya tiene datos, revisa posibles conflictos de correo/clave antes de ejecutarlo.

## 3. Crear el servicio en Render Free

1. Entra a **https://render.com** y conecta tu cuenta de GitHub.
2. **New → Blueprint**.
3. Selecciona el repositorio `Melchorizo-42/mediquiz`.
4. Render detecta `render.yaml` y propone el plan **Free**.
5. Configura las variables:

| Variable | Valor |
|---|---|
| `DATABASE_URL` | Cadena pooled de Neon |
| `ADMIN_EMAIL` | Tu correo de administrador |
| `ADMIN_PASSWORD` | Contraseña inicial fuerte |
| `ADMIN_NAME` | Tu nombre |
| `APP_URL` | URL HTTPS de Render, por ejemplo `https://mediquiz.onrender.com` |

`HOST`, `PORT`, `NODE_ENV`, `COOKIE_SECURE` y `TRUST_PROXY` ya están definidos en `render.yaml`.

6. Deploy.

El contenedor ejecuta `setup.js` antes de arrancar:

- crea tablas e índices si faltan;
- siembra las 63 claves solo si `medications` está vacía;
- crea el administrador solo si su correo no existe;
- crea una invitación inicial solo si no hay ninguna.

No borra datos existentes.

## 4. Verificar

Abre:

- `https://TU-URL.onrender.com/api/health` → debe responder `ok: true`, `medications: 63`, `database: "postgres"`.
- `https://TU-URL.onrender.com/login` → inicia sesión con `ADMIN_EMAIL`/`ADMIN_PASSWORD`.
- **Administración → Invitaciones** → crea un código y copia el enlace.
- El enlace tiene la forma `https://TU-URL.onrender.com/registro?invite=CODIGO`.

Render Free puede tardar en despertar tras unos minutos de inactividad. Neon no se apaga y conserva los datos.

## 5. Variables

| Variable | Uso |
|---|---|
| `DATABASE_URL` | PostgreSQL de Neon; obligatoria en producción |
| `PGLITE_PATH` | Solo desarrollo local sin PostgreSQL |
| `HOST` | `0.0.0.0` en contenedor |
| `PORT` | `8080` en Render |
| `NODE_ENV` | `production` |
| `COOKIE_SECURE` | `true` con HTTPS |
| `TRUST_PROXY` | `true` detrás de Render/proxy |
| `ADMIN_EMAIL` | Administrador inicial |
| `ADMIN_PASSWORD` | Contraseña inicial; cámbiala después |
| `ADMIN_NAME` | Nombre visible |
| `APP_URL` | URL pública exacta |

## 6. Alternativas

### Docker/VPS

```bash
docker compose up -d --build
```

Sin `DATABASE_URL`, usa un volumen PGlite local. Con `DATABASE_URL`, usa Neon y el volumen no es necesario.

### Railway / Fly.io

También aceptan el Dockerfile. Configura `DATABASE_URL` de Neon y las variables de administrador; no necesitas volumen si usas Neon.

### Vercel/Cloudflare

El backend es Express con `pg`; se puede adaptar a funciones serverless, pero requiere trabajo adicional. La combinación recomendada y ya soportada es **Render Free + Neon**.

## 7. Respaldos

Neon permite restaurar desde su consola y crear ramas de base de datos. Para un respaldo lógico:

```bash
pg_dump "$DATABASE_URL" --no-owner --no-privileges -f mediquiz-backup.sql
```

Guarda el archivo fuera de Neon y del repositorio.

## 8. Seguridad

- No subas `.env`, `DATABASE_URL` ni contraseñas al repositorio.
- Cambia `ADMIN_PASSWORD` después del primer acceso.
- Usa HTTPS; `COOKIE_SECURE=true`.
- Mantén `TRUST_PROXY=true` solo detrás de un proxy de confianza.
- Revoca las API keys de Render/GitHub cuando termines de configurar.
- Las invitaciones son códigos de acceso: no las publiques abiertamente.

## 9. Problemas comunes

| Síntoma | Revisión |
|---|---|
| `DB_UNAVAILABLE` | `DATABASE_URL` incorrecta, sin `sslmode=require` o Neon pausado |
| `password authentication failed` | Usuario/contraseña de Neon; vuelve a copiar la cadena |
| Health check falla | Revisa logs de Render; el contenedor ejecuta `setup` y luego `index` |
| El servicio tarda en abrir | Render Free se durmió; la primera visita lo despierta |
| Invitación no funciona | Código vencido, agotado o revocado |
| Enlace de invitación apunta a localhost | Crea/copia la invitación desde la URL pública, no desde `127.0.0.1` |

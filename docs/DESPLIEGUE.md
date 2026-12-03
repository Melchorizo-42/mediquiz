# Despliegue de MEDIQUIZ

## Estado actual

La app está completa para ejecutarse en local o en la red Wi-Fi. **No está publicada todavía en GitHub ni en un host cloud** porque esta sesión no tiene acceso a una cuenta de GitHub ni a un proveedor de hosting.

El código ya incluye:

- `Dockerfile` multi-stage con Node 24 y pnpm.
- `docker-compose.yml` para un VPS o servidor propio.
- `render.yaml` con disco persistente de 1 GB y health check.
- `/api/health` para monitoreo.
- `HOST=0.0.0.0` y `PORT` configurables.
- `DB_PATH` apuntando a un volumen persistente.

## Opción recomendada: GitHub + Render con disco persistente

Es la ruta más corta para conservar SQLite y que las invitaciones funcionen sin tu PC.

### 1. Crear el repositorio en GitHub

1. Entra a https://github.com/new.
2. Nombre sugerido: `mediquiz`.
3. Privado.
4. No agregues README ni .gitignore (ya existen).
5. Copia la URL del repositorio.

### 2. Subir el proyecto

Desde esta carpeta:

```bash
git init
git add .
git commit -m "MEDIQUIZ: app completa, modo experto y juegos"
git branch -M main
git remote add origin https://github.com/TU-USUARIO/mediquiz.git
git push -u origin main
```

Si Git pide credenciales, usa un **Personal Access Token** con permiso `repo` como contraseña, no tu contraseña normal.

También puedes usar GitHub CLI:

```bash
gh auth login --hostname github.com --git-protocol https --web --scopes repo
powershell -ExecutionPolicy Bypass -File scripts/publish-github.ps1
```

El script crea el repositorio privado `mediquiz`, configura `origin` y hace push. No imprime ni almacena tu contraseña.

Verifica antes de subir:

```bash
git status
```

No deben aparecer `.env`, `data/*.db`, `node_modules/`, `dist/` ni `screenshots2/`. El `.gitignore` ya los excluye.

### 3. Crear el servicio en Render

1. Entra a https://render.com y conecta tu cuenta de GitHub.
2. **New → Blueprint** y selecciona el repositorio.
3. Render detecta `render.yaml`.
4. Plan **Starter** (el disco persistente no está disponible en el plan gratuito).
5. Configura las variables que Render pedirá:
   - `ADMIN_EMAIL`: tu correo de administrador.
   - `ADMIN_PASSWORD`: una contraseña nueva y fuerte.
   - `APP_URL`: la URL HTTPS que Render asigne, por ejemplo `https://mediquiz.onrender.com`.
6. Deploy.

El disco se monta en `/app/data`; `DB_PATH=/app/data/mediquiz.db`. El contenedor ejecuta `setup` al arrancar; si la base ya existe, no reinicia el catálogo ni borra el progreso.

### 4. Primer acceso

- Abre la URL de Render.
- Inicia sesión con `ADMIN_EMAIL` / `ADMIN_PASSWORD`.
- Cambia la contraseña desde **Mi perfil → Seguridad**.
- Crea una invitación en **Administración → Invitaciones** y compártela.
- Las personas invitadas pueden registrarse y usar la app aunque tu PC esté apagada.

### 5. Respaldo

Render permite descargar el volumen o usar `scp`/shell. También puedes exportar el catálogo como CSV desde administración. Para respaldar toda la base:

```bash
# Ejemplo local; en Render usa la consola del servicio
sqlite3 data/mediquiz.db ".backup '/tmp/mediquiz-backup.db'"
```

Guarda el archivo fuera del servidor.

## Opción B: VPS con Docker

Requisitos: un VPS con Docker y un dominio (recomendado).

```bash
git clone https://github.com/TU-USUARIO/mediquiz.git
cd mediquiz
cp .env.example .env
# Edita ADMIN_EMAIL, ADMIN_PASSWORD, APP_URL y COOKIE_SECURE=true
docker compose up -d --build
```

El volumen `mediquiz-data` conserva la base. Para HTTPS, coloca Caddy, Nginx o Traefik delante del puerto `8787` y emite un certificado. Con HTTPS, `COOKIE_SECURE=true` y la PWA queda instalable.

## Opción C: Railway / Fly.io

También aceptan Docker y volúmenes persistentes:

- Railway: crea un proyecto desde el repositorio, agrega un volumen en `/app/data` y las variables de entorno.
- Fly.io: `fly launch`, crea un volumen `mediquiz_data`, monta en `/app/data` y define `DB_PATH=/app/data/mediquiz.db`.

En ambos casos el comando de arranque del contenedor ya ejecuta `setup` y `start`.

## Opción D: serverless (Vercel, Cloudflare)

No es compatible con el código actual sin cambios:

- **Vercel** no conserva un archivo SQLite entre ejecuciones. Necesitas Postgres/Neon o Turso.
- **Cloudflare Workers + D1** requiere reescribir la capa de datos (`node:sqlite` es síncrono y D1 es asíncrono).

Si se elige esta ruta, el trabajo pendiente es adaptar `server/db.ts` y todas las consultas. No es un simple cambio de variable.

## Variables de entorno

| Variable | Uso |
|---|---|
| `HOST` | `0.0.0.0` en contenedor |
| `PORT` | `8080` en Docker/Render; `8787` en local |
| `DB_PATH` | `/app/data/mediquiz.db` en producción |
| `COOKIE_SECURE` | `true` con HTTPS |
| `TRUST_PROXY` | `true` detrás de Render, Caddy, Nginx o Traefik |
| `ADMIN_EMAIL` | Correo del administrador inicial |
| `ADMIN_PASSWORD` | Contraseña inicial; cámbiala después |
| `ADMIN_NAME` | Nombre visible |
| `APP_URL` | URL pública exacta, para enlaces de invitación |

## Qué falta para publicar

1. Autorizar una cuenta de GitHub (token o acceso interactivo).
2. Elegir el host y autorizar su cuenta.
3. Configurar las variables y el disco.
4. Desplegar y verificar la URL pública.
5. Cambiar la contraseña inicial y crear la primera invitación real.

Sin esos accesos no se puede afirmar que la app esté publicada. El código y la configuración ya están listos para hacerlo.

# Despliegue en GitHub Pages

## Requisitos

- Repositorio `Melchorizo-42/mediquiz`.
- Rama `main` con la versión estática fusionada.
- GitHub Pages habilitado.
- Node 24 y pnpm 12.25.1 (los configura el workflow).

No se necesitan Render, Neon, PostgreSQL, PGlite, secretos ni tarjetas.

## 1. Revisar y fusionar la rama

La conversión vive en `static-pages`. Primero revisa el Pull Request hacia `main`; no se fusiona automáticamente.

Después de fusionar, el workflow **Deploy GitHub Pages** se ejecuta con el push a `main`.

## 2. Activar GitHub Pages

1. Abre **Settings → Pages** en el repositorio.
2. En **Build and deployment**, selecciona **Source: GitHub Actions**.
3. No elijas “Deploy from a branch”; el workflow genera y sube `dist`.
4. Si es la primera vez, ejecuta manualmente **Actions → Deploy GitHub Pages → Run workflow**.

URL esperada:

```text
https://melchorizo-42.github.io/mediquiz/
```

## 3. Workflow

[`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml):

- checkout;
- pnpm 12.25.1;
- Node 24;
- `pnpm install --frozen-lockfile`;
- `pnpm test`;
- `pnpm build:static` con `VITE_BASE_PATH=/mediquiz/`;
- `actions/configure-pages`;
- `actions/upload-pages-artifact` con `dist`;
- `actions/deploy-pages`.

Permisos:

```yaml
permissions:
  contents: read
  pages: write
  id-token: write
```

## 4. Base y rutas

`vite.config.ts` usa:

```ts
base: process.env.VITE_BASE_PATH || "/mediquiz/"
```

La app usa `HashRouter`, por lo que las secciones quedan así:

```text
https://melchorizo-42.github.io/mediquiz/#/catalogo
https://melchorizo-42.github.io/mediquiz/#/quiz
https://melchorizo-42.github.io/mediquiz/#/juegos
```

No se necesita un `404.html` especial ni reescrituras del servidor.

### Dominio propio

Si usas un dominio en la raíz:

```bash
VITE_BASE_PATH=/ pnpm build:static
```

Configura el dominio en **Settings → Pages → Custom domain** y crea el registro DNS correspondiente.

## 5. Verificación posterior

1. Abre la URL publicada.
2. Comprueba catálogo, buscador y ficha.
3. Completa un quiz y un reto diario.
4. Abre cada juego y completa una partida.
5. Exporta el progreso desde Ajustes e impórtalo.
6. Recarga la página y confirma que el progreso sigue.
7. Con el sitio ya cargado, activa modo avión y recarga una sección.
8. Revisa la consola: no debe haber peticiones a `/api/*` ni errores.

## 6. PWA

- El manifest y el service worker se publican desde `public/`.
- El registro se hace en `main.tsx` con la base de Pages.
- La instalación y el modo offline requieren HTTPS (GitHub Pages lo proporciona).
- Si cambias el service worker, incrementa `VERSION` en `public/sw.js` para invalidar cachés antiguas.

## 7. Problemas frecuentes

### La página abre en blanco

Revisa que el workflow haya usado `VITE_BASE_PATH=/mediquiz/` y que `dist/index.html` apunte a `/mediquiz/assets/`.

### 404 al recargar una ruta

La app usa `HashRouter`; las rutas deben incluir `#/`. Si se cambia a `BrowserRouter`, hace falta un fallback `404.html`.

### El progreso no aparece

El progreso es local. Revisa que no estés en una ventana privada, que no hayas borrado los datos del sitio y que el navegador permita `localStorage`.

### El service worker sirve una versión anterior

Incrementa `VERSION` en `public/sw.js`, vuelve a desplegar y recarga sin caché.

### El workflow no publica

Comprueba **Settings → Pages → Source: GitHub Actions** y que el repositorio permita Pages. Revisa los permisos del workflow y la rama (`main`).

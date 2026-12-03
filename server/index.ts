import express from "express";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "./config.js";
import { attachUser, requireAdmin, requireAuth } from "./auth.js";
import { closeDb, initDb, one } from "./db.js";
import { errorHandler, notFound, requireJson } from "./http.js";
import { seedCatalog } from "./seed.js";
import { authRouter } from "./routes/auth.js";
import { catalogRouter } from "./routes/catalog.js";
import { quizRouter } from "./routes/quiz.js";
import { communityRouter } from "./routes/community.js";
import { gamesRouter } from "./routes/games.js";
import { adminRouter } from "./routes/admin.js";

await initDb();
if (((await one<{ n: number }>("SELECT COUNT(*) AS n FROM medications"))?.n ?? 0) === 0) {
  const seeded = await seedCatalog();
  console.log(`[mediquiz] catálogo inicial sembrado: ${seeded.total} claves.`);
}
if (((await one<{ n: number }>("SELECT COUNT(*) AS n FROM users"))?.n ?? 0) === 0) {
  console.warn("[mediquiz] No hay usuarios. Ejecuta `npm run setup` para crear el administrador.");
}

export const app = express();
app.disable("x-powered-by");
app.set("trust proxy", process.env.TRUST_PROXY === "true" ? 1 : false);

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      "img-src 'self' data: blob:",
      "font-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "script-src 'self'",
      "connect-src 'self'",
      "manifest-src 'self'",
      "worker-src 'self' blob:",
    ].join("; "),
  );
  if (config.env === "production" && config.appUrl.startsWith("https://")) {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  if (req.path.startsWith("/api")) res.setHeader("Cache-Control", "no-store");
  next();
});

app.use(express.json({ limit: "4mb" }));
app.use(express.urlencoded({ extended: false, limit: "1mb" }));

app.get("/api/health", async (_req, res) => {
  try {
    const medications = (await one<{ n: number }>("SELECT COUNT(*) AS n FROM medications"))?.n ?? 0;
    res.json({ ok: true, app: "MEDIQUIZ", medications, database: config.databaseUrl ? "postgres" : "pglite", time: new Date().toISOString() });
  } catch {
    res.status(503).json({ ok: false, app: "MEDIQUIZ", error: "DB_UNAVAILABLE", time: new Date().toISOString() });
  }
});

app.use("/api", requireJson, attachUser);
app.use("/api/auth", authRouter);
app.use("/api", requireAuth, catalogRouter);
app.use("/api/quiz", requireAuth, quizRouter);
app.use("/api/games", requireAuth, gamesRouter);
app.use("/api", requireAuth, communityRouter);
app.use("/api/admin", requireAdmin, adminRouter);

app.use("/api", notFound);
app.use(errorHandler);

const distPath = resolve(process.cwd(), "dist");
if (existsSync(resolve(distPath, "index.html"))) {
  app.use(express.static(distPath, { index: false, maxAge: "1h", setHeaders: (res, path) => {
    if (path.includes(`${resolve(distPath, "assets")}`)) res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  } }));
  app.get("*", (_req, res) => {
    res.setHeader("Cache-Control", "no-cache");
    res.sendFile(resolve(distPath, "index.html"));
  });
} else {
  app.get("/", (_req, res) => {
    res.type("html").send(
      `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>MEDIQUIZ API</title>
       <style>body{font-family:system-ui;background:#071a33;color:#eaf2ff;display:grid;place-items:center;min-height:100vh;margin:0}
       main{max-width:560px;padding:40px;background:#0d2748;border-radius:24px;border:1px solid #1c3f6b}
       code{background:#061528;padding:2px 6px;border-radius:6px;color:#7ef0c8} a{color:#8dc5ff}</style></head>
       <body><main><h1>MEDIQUIZ · API en línea</h1>
       <p>El frontend aún no está compilado. Para desarrollo abre <a href="http://127.0.0.1:5173">http://127.0.0.1:5173</a> con <code>npm run dev</code>.</p>
       <p>Para producción ejecuta <code>npm run build</code> y luego <code>npm start</code>; esta misma dirección servirá la app.</p>
       <p><a href="/api/health">/api/health</a></p></main></body></html>`,
    );
  });
}

const server = app.listen(config.port, config.host, () => {
  const host = config.host === "0.0.0.0" ? "localhost" : config.host;
  console.log(`[mediquiz] escuchando en http://${host}:${config.port}`);
  console.log(`[mediquiz] base de datos: ${config.databaseUrl ? "PostgreSQL (DATABASE_URL)" : `PGlite local (${config.pglitePath})`}`);
});

server.on("error", (error: NodeJS.ErrnoException) => {
  if (error.code === "EADDRINUSE") {
    console.error(`[mediquiz] El puerto ${config.port} está ocupado. Cambia PORT en .env.`);
  } else {
    console.error("[mediquiz] error del servidor:", error);
  }
  process.exitCode = 1;
});

function shutdown(): void {
  server.close(() => {
    void closeDb().finally(() => process.exit(0));
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

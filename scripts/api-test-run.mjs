/**
 * Ejecuta la suite de integración contra un servidor aislado con PostgreSQL
 * embebido (PGlite), sin tocar la base de desarrollo ni requerir Neon.
 */
import { spawn, spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const node = process.execPath;
const pglitePath = resolve(root, "data/test-pglite");
const port = 8788;
const env = {
  ...process.env,
  NODE_ENV: "test",
  DATABASE_URL: "",
  PGLITE_PATH: pglitePath,
  HOST: "127.0.0.1",
  PORT: String(port),
  APP_URL: `http://127.0.0.1:${port}`,
  COOKIE_SECURE: "false",
  TRUST_PROXY: "false",
  ADMIN_NAME: "Admin de Pruebas",
  ADMIN_EMAIL: "test-admin@mediquiz.mx",
  ADMIN_PASSWORD: "TestAdmin2026!",
  TEST_BASE_URL: `http://127.0.0.1:${port}`,
  TEST_ADMIN_EMAIL: "test-admin@mediquiz.mx",
  TEST_ADMIN_PASSWORD: "TestAdmin2026!",
};

rmSync(pglitePath, { recursive: true, force: true });

const compile = spawnSync(node, ["node_modules/typescript/bin/tsc", "-p", "tsconfig.server.json"], {
  cwd: root,
  env,
  stdio: "inherit",
});
if (compile.status !== 0) process.exit(compile.status ?? 1);

const setup = spawnSync(node, ["dist-server/server/setup.js"], { cwd: root, env, stdio: "inherit" });
if (setup.status !== 0) process.exit(setup.status ?? 1);

const server = spawn(node, ["dist-server/server/index.js"], {
  cwd: root,
  env,
  stdio: ["ignore", "inherit", "inherit"],
});

let exitCode = 1;
try {
  let ready = false;
  for (let attempt = 0; attempt < 80; attempt++) {
    await new Promise((resolveSleep) => setTimeout(resolveSleep, 250));
    try {
      const response = await fetch(`http://127.0.0.1:${port}/api/health`);
      if (response.ok) {
        ready = true;
        break;
      }
    } catch {
      // El servidor todavía está iniciando.
    }
  }
  if (!ready) throw new Error("El servidor de pruebas no respondió en el tiempo esperado.");

  const tests = spawnSync(node, ["scripts/api-test.mjs"], { cwd: root, env, stdio: "inherit" });
  exitCode = tests.status ?? 1;
} catch (error) {
  console.error(error);
  exitCode = 1;
} finally {
  server.kill("SIGTERM");
  await new Promise((resolveExit) => {
    const timer = setTimeout(resolveExit, 5000);
    server.once("exit", () => {
      clearTimeout(timer);
      resolveExit();
    });
  });
  rmSync(pglitePath, { recursive: true, force: true });
}
process.exit(exitCode);

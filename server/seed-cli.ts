import { config } from "./config.js";
import { initDb, one } from "./db.js";
import { seedCatalog } from "./seed.js";

await initDb();
const result = await seedCatalog();
const totalUsers = (await one<{ n: number }>("SELECT COUNT(*) AS n FROM users"))?.n ?? 0;
console.log(`Catálogo: ${result.total} claves (${result.inserted} insertadas). Usuarios: ${totalUsers}.`);
if (!config.adminPassword) {
  console.log("Aviso: no hay ADMIN_PASSWORD en .env; ejecuta `npm run setup` para crear el administrador.");
}

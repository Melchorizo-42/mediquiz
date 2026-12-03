/* Pruebas de integración de MEDIQUIZ contra un servidor aislado con PGlite.
   Normalmente se ejecutan con `npm run test:api`, que inicia el servidor.
*/
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const base = process.env.TEST_BASE_URL || "http://127.0.0.1:8788";
const adminEmail = process.env.TEST_ADMIN_EMAIL || "test-admin@mediquiz.mx";
const adminPassword = process.env.TEST_ADMIN_PASSWORD || "TestAdmin2026!";
let passed = 0;
const failures = [];

function ok(condition, message, extra) {
  if (condition) {
    passed++;
    console.log(`  ok  ${message}`);
  } else {
    failures.push(message);
    console.error(`  FALLO  ${message}`, extra ?? "");
  }
}

class Session {
  cookie = "";
  async call(path, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (this.cookie) headers.cookie = this.cookie;
    let body = options.body;
    if (body && !(body instanceof FormData) && typeof body !== "string") {
      headers["content-type"] = "application/json";
      body = JSON.stringify(body);
    }
    const res = await fetch(base + path, { ...options, headers, body });
    const setCookie = res.headers.getSetCookie();
    if (setCookie.length) this.cookie = setCookie.map((c) => c.split(";")[0]).join("; ");
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    return { status: res.status, data, headers: res.headers, text };
  }
  get(path) {
    return this.call(path);
  }
  post(path, body) {
    return this.call(path, { method: "POST", body });
  }
  patch(path, body) {
    return this.call(path, { method: "PATCH", body });
  }
  del(path) {
    return this.call(path, { method: "DELETE" });
  }
}

const admin = new Session();
const anon = new Session();

console.log("\nSalud y autenticación");
const health = await anon.get("/api/health");
ok(health.status === 200 && health.data.app === "MEDIQUIZ", "health responde");
ok(health.data.database === "pglite" || health.data.database === "postgres", "health identifica PostgreSQL");
const noAuth = await anon.get("/api/stats");
ok(noAuth.status === 401, "sin sesión /api/stats devuelve 401");
const badLogin = await anon.post("/api/auth/login", { email: adminEmail, password: "incorrecta" });
ok(badLogin.status === 401, "contraseña incorrecta rechazada");
const login = await admin.post("/api/auth/login", { email: adminEmail, password: adminPassword });
ok(login.status === 200 && login.data.user.role === "admin", "login de administrador");
ok(admin.cookie.includes("mq_session="), "cookie de sesión emitida");

console.log("\nCatálogo");
const catalog = await admin.get("/api/medications?pageSize=100");
ok(catalog.status === 200 && catalog.data.total === 63, "catálogo inicial con 63 claves");
const p104 = catalog.data.items.find((m) => m.clave === "0104");
ok(p104?.concentracion === "500 mg" && p104?.cantidad === "10 tabletas", "0104 conserva ceros y datos");
const odd = catalog.data.items.find((m) => m.clave === "4308.01");
ok(Boolean(odd), "clave 4308.01 se conserva como texto");
const enriched = catalog.data.items.find((m) => m.clave === "4241");
ok(enriched?.concentracion === "8 mg" && enriched?.notaDatos === "", "compendio completa concentración de dexametasona");
const conflict = catalog.data.items.find((m) => m.clave === "0108");
ok(conflict?.notaDatos.includes("0804") && conflict?.verificado === false, "conflicto de clave conservado y notificado");
ok(conflict?.warnings.some((w) => w.code === "CLAVE_EN_REVISION"), "conflicto visible como advertencia pública");
const corrected = catalog.data.items.find((m) => m.clave === "1207");
ok(corrected?.verificado === true && corrected?.notaDatos.includes("corregida de 1007"), "clave 1007 corregida a 1207");
const pending = catalog.data.items.find((m) => m.clave === "2714");
ok(pending && !pending.concentracion && pending.notaDatos.length > 0, "dato no localizado queda pendiente, sin inventar");
const search = await admin.get("/api/medications?q=paracetamol&pageSize=100");
ok(search.data.total >= 3, "búsqueda por nombre");
const searchKey = await admin.get("/api/medications?q=0104&pageSize=100");
ok(searchKey.data.items.length === 1 && searchKey.data.items[0].clave === "0104", "búsqueda por clave");
const detail = await admin.get(`/api/medications/${p104.id}`);
ok(detail.status === 200 && detail.data.medication.nombre === "PARACETAMOL", "ficha individual");

console.log("\nImportación (DOCX, PDF, XLSX)");
async function upload(session, filePath, mime = "application/octet-stream") {
  const filename = filePath.split(/[\\/]/).pop();
  const form = new FormData();
  form.append("file", new Blob([readFileSync(filePath)], { type: mime }), filename);
  return session.call("/api/admin/import/parse", { method: "POST", body: form });
}
const docxParse = await upload(admin, resolve("data/fuente/CLAVES DE COMERCIALIZADORA ASERCA.docx"));
ok(docxParse.status === 200 && docxParse.data.rows.length === 63, "DOCX extrae 63 filas");
ok(docxParse.data.stats.ready === 63, "DOCX: 63 filas sin errores de nombre", docxParse.data.stats);
ok(docxParse.data.rows.find((r) => r.clave === "3616")?.nombre === "SOLUCION HARTMANN", "DOCX: Solución Hartmann conserva nombre");
const hartmann = docxParse.data.rows.find((r) => r.clave === "3616");
ok(hartmann?.presentacion === "Solución" && hartmann?.cantidad === "1000 ml", "DOCX: presentación Hartmann dividida");
const pdfParse = await upload(admin, resolve("data/fuente/prueba.pdf"), "application/pdf");
ok(pdfParse.status === 200 && pdfParse.data.rows.length === 63, "PDF extrae 63 filas", pdfParse.data?.stats);
const pdfHartmann = pdfParse.data.rows.find((r) => r.clave === "3616");
ok(pdfHartmann?.nombre === "SOLUCION HARTMANN", "PDF corrige nombre con forma al inicio", pdfHartmann);
const xlsxParse = await upload(admin, resolve("data/fuente/prueba-claves.xlsx"), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
ok(xlsxParse.status === 200 && xlsxParse.data.rows.length === 63, "XLSX extrae 63 filas");
ok(xlsxParse.data.rows.every((r) => /^\d{4}(?:\.\d{1,2})?$/.test(r.clave)), "XLSX conserva ceros iniciales");
ok(xlsxParse.data.stats.existingRecords === 62, "XLSX detecta 62 claves existentes");
ok(xlsxParse.data.stats.newRecords === 1 && xlsxParse.data.rows.some((r) => r.clave === "1007"), "XLSX deja visible la clave 1007 del documento original");

console.log("\nImportación: confirmación y duplicados");
const importRows = [
  {
    clave: "2714",
    nombre: "COMPLEJO B",
    concentracion: "0.5 mg",
    presentacion: "Tabletas",
    cantidad: "30 tabletas",
    presentacionOriginal: "MG 30 TABLETAS",
  },
  {
    clave: "9999",
    nombre: "MEDICAMENTO DE PRUEBA (FICTICIO)",
    concentracion: "1 mg",
    presentacion: "Tabletas",
    cantidad: "10 tabletas",
    presentacionOriginal: "1 MG 10 TABLETAS",
  },
];
const commit = await admin.post("/api/admin/import/commit", { filename: "prueba-integracion.docx", updateExisting: true, rows: importRows });
ok(commit.status === 200 && commit.data.created === 1 && commit.data.updated === 1, "commit crea 1 y actualiza 1", commit.data);
const updated = await admin.get("/api/medications?q=2714&pageSize=100");
ok(updated.data.items[0]?.concentracion === "0.5 mg", "actualización aplicada");
const duplicateCommit = await admin.post("/api/admin/import/commit", { filename: "duplicado.docx", updateExisting: false, rows: [importRows[1]] });
ok(duplicateCommit.status === 200 && duplicateCommit.data.skipped === 1, "clave existente se omite sin autorización");
const duplicatePayload = await admin.post("/api/admin/import/commit", { filename: "duplicado.docx", updateExisting: false, rows: [importRows[1], importRows[1]] });
ok(duplicatePayload.status === 409, "claves repetidas en el payload se rechazan");
const testMed = (await admin.get("/api/medications?q=9999&pageSize=100")).data.items[0];
ok(testMed?.clave === "9999", "registro ficticio de prueba creado en BD aislada");
const delTest = await admin.del(`/api/admin/medications/${testMed.id}`);
ok(delTest.status === 200, "registro de prueba eliminado");

console.log("\nCRUD de catálogo y fuente");
const create = await admin.post("/api/admin/medications", {
  clave: "8888",
  nombre: "REGISTRO DE PRUEBA (FICTICIO)",
  concentracion: "",
  presentacion: "Tabletas",
  cantidad: "5 tabletas",
  fuente: "Prueba automatizada",
  fuenteUrl: "",
  verificado: false,
  notaDatos: "Nota de prueba",
});
ok(create.status === 201, "crear medicamento de prueba");
ok(create.data.medication.notaDatos === "Nota de prueba", "nota de revisión guardada");
const createdId = create.data.medication.id;
const verifyWithoutUrl = await admin.patch(`/api/admin/medications/${createdId}`, { verificado: true });
ok(verifyWithoutUrl.status === 400, "verificar sin URL se rechaza");
const patch = await admin.patch(`/api/admin/medications/${createdId}`, {
  concentracion: "2 mg",
  fuente: "Fuente oficial de prueba",
  fuenteUrl: "https://www.gob.mx/salud",
  verificado: true,
});
ok(patch.status === 200 && patch.data.medication.verificado === true && patch.data.medication.concentracion === "2 mg", "editar y verificar con fuente");
const badKey = await admin.post("/api/admin/medications", { clave: "12A4", nombre: "MAL", presentacion: "Tabletas" });
ok(badKey.status === 400, "clave no numérica rechazada");
await admin.del(`/api/admin/medications/${createdId}`);

console.log("\nInvitaciones y roles");
const invitesBefore = await admin.get("/api/admin/invites");
ok(invitesBefore.status === 200 && invitesBefore.data.invites.length >= 1, "listado de invitaciones");
const newInvite = await admin.post("/api/admin/invites", { note: "Invitación de prueba", maxUses: 2, expiresDays: 1 });
ok(newInvite.status === 201 && newInvite.data.invite.code.startsWith("MQ-"), "crear invitación");
const code = newInvite.data.invite.code;
const inviteCheck = await anon.get(`/api/auth/invite/${code}`);
ok(inviteCheck.data.valid === true, "validar invitación");
const user = new Session();
const email = `test-user-${Date.now()}@mediquiz.mx`;
const register = await user.post("/api/auth/register", { code, name: "Usuario de Prueba", email, password: "UsuarioSeguro2026!" });
ok(register.status === 201 && register.data.user.role === "user", "registro con invitación");
const userAdmin = await user.get("/api/admin/overview");
ok(userAdmin.status === 403, "usuario no administra");
const meUser = await user.get("/api/auth/me");
ok(meUser.status === 200 && meUser.data.user.email === email, "sesión de usuario registrada");
const inviteCheckAfter = await anon.get(`/api/auth/invite/${code}`);
ok(inviteCheckAfter.data.remaining === 1, "invitación descuenta un uso");

console.log("\nProgreso, flashcards y quiz");
const deck = await user.get("/api/study/deck?mode=clave&source=smart&limit=5");
ok(deck.status === 200 && deck.data.cards.length === 5, "mazo de 5 tarjetas");
ok(deck.data.cards.every((card) => card.mode === "clave"), "modo estándar clave");
for (const card of deck.data.cards.slice(0, 3)) {
  const review = await user.post("/api/study/review", { medicationId: card.med.id, grade: 3, mode: card.mode });
  ok(review.status === 200 && review.data.xp === 10, `repaso guardado (${card.med.clave})`);
}
const productDeck = await user.get("/api/study/deck?mode=producto&source=smart&limit=3");
ok(productDeck.status === 200 && productDeck.data.cards.every((card) => card.mode === "producto"), "mazo estándar producto → clave");
const presentationDeck = await user.get("/api/study/deck?mode=experto_presentacion&source=todos&limit=3");
ok(presentationDeck.status === 200 && presentationDeck.data.cards.length > 0 && presentationDeck.data.cards.every((card) => card.mode === "experto_presentacion"), "mazo experto de presentación");
const expertDeck = await user.get("/api/study/deck?mode=experto_concentracion&source=todos&limit=3");
ok(expertDeck.status === 200 && expertDeck.data.cards.length > 0 && expertDeck.data.cards.every((card) => card.mode === "experto_concentracion"), "mazo experto de concentración");
const expertDeckReview = await user.post("/api/study/review", { medicationId: expertDeck.data.cards[0].med.id, grade: 2, mode: "experto_concentracion" });
ok(expertDeckReview.status === 200, "reseña experta registrada");

const quiz = await user.post("/api/quiz/start", { mode: "quiz" });
ok(quiz.status === 200 && quiz.data.questions.length === 10, "quiz de 10 preguntas");
ok(quiz.data.expert === false, "quiz estándar por defecto");
ok(quiz.data.questions.every((q) => q.options.length === 4 && new Set(q.options).size === 4), "4 opciones únicas");
ok(quiz.data.questions.every((q) => q.correct === undefined), "respuestas no expuestas al iniciar");
ok(new Set(quiz.data.questions.map((q) => q.medId)).size === 10, "sin medicamentos repetidos en el quiz");
ok(quiz.data.questions.every((q) => ["producto_clave", "clave_producto"].includes(q.type)), "solo tipos estándar");
ok(quiz.data.questions.some((q) => q.type === "producto_clave") && quiz.data.questions.some((q) => q.type === "clave_producto"), "ambas direcciones estándar");
ok(quiz.data.questions.every((q) => q.options.every((option) => !option.includes("No aplica"))), "opciones estándar sin concentraciones no aplicables");
const answerChecks = [];
for (let i = 0; i < quiz.data.questions.length; i++) {
  const question = quiz.data.questions[i];
  const ans = await user.post("/api/quiz/answer", { sessionId: quiz.data.sessionId, idx: i, selected: 0, responseMs: 800 });
  ok(ans.status === 200 && ans.data.correctIndex >= 0 && ans.data.correctIndex < 4, `respuesta ${i + 1} evaluada`);
  answerChecks.push({ question, answer: ans.data });
}
const finish = await user.post("/api/quiz/finish", { sessionId: quiz.data.sessionId });
ok(finish.status === 200 && finish.data.result.review.length === 10, "quiz finalizado con revisión");
ok(finish.data.result.score === answerChecks.filter((x) => x.answer.correct).length, "puntuación coherente");
for (const { question, answer } of answerChecks) {
  if (question.type === "clave_producto") {
    const correct = question.options[answer.correctIndex];
    ok(correct.includes(" · "), `producto completo en opción correcta (${correct.slice(0, 40)})`);
  }
}

const expertQuiz = await user.post("/api/quiz/start", { mode: "quiz", expert: true });
ok(expertQuiz.status === 200 && expertQuiz.data.expert === true, "quiz experto inicia");
ok(expertQuiz.data.questions.every((q) => ["clave_presentacion", "clave_concentracion"].includes(q.type)), "solo tipos expertos");
await user.post("/api/quiz/finish", { sessionId: expertQuiz.data.sessionId });

console.log("\nReto diario y contrarreloj");
const dailyStart = await user.post("/api/quiz/start", { mode: "daily" });
ok(dailyStart.status === 200 && dailyStart.data.questions?.length === 5, "reto diario de 5 preguntas");
for (let i = 0; i < dailyStart.data.questions.length; i++) {
  const ans = await user.post("/api/quiz/answer", { sessionId: dailyStart.data.sessionId, idx: i, selected: 0, responseMs: 500 });
  ok(ans.status === 200, `reto diario respuesta ${i + 1}`);
}
const dailyFinish = await user.post("/api/quiz/finish", { sessionId: dailyStart.data.sessionId });
ok(dailyFinish.status === 200 && dailyFinish.data.result.mode === "daily", "reto diario finalizado");
const dailyAgain = await user.post("/api/quiz/start", { mode: "daily" });
ok(dailyAgain.data.completed === true, "segundo reto del día bloqueado");
const todayStatus = await user.get("/api/quiz/daily-status");
ok(todayStatus.data.completed === true, "estado diario persistido");
const timeAttack = await user.post("/api/quiz/start", { mode: "timeattack" });
ok(timeAttack.status === 200 && timeAttack.data.seconds === 60 && timeAttack.data.questions.length === 30, "contrarreloj de 30 preguntas y 60 s");
const taAnswer = await user.post("/api/quiz/answer", { sessionId: timeAttack.data.sessionId, idx: 0, selected: 1, responseMs: 300 });
ok(taAnswer.status === 200, "respuesta de contrarreloj");
const taFinish = await user.post("/api/quiz/finish", { sessionId: timeAttack.data.sessionId });
ok(taFinish.status === 200 && typeof taFinish.data.result.bestTimeAttack === "number", "contrarreloj finalizado con récord");

console.log("\nJuegos");
const gameMed = (await user.get("/api/medications?pageSize=100")).data.items.find((m) => m.clave === "0104");
const gameAttempt = await user.post("/api/games/attempt", { game: "memorama", medicationId: gameMed.id, correct: true, responseMs: 500 });
ok(gameAttempt.status === 200 && gameAttempt.data.xp === 8, "intento de juego registra XP");
const gameWrong = await user.post("/api/games/attempt", { game: "parejas", medicationId: gameMed.id, correct: false });
ok(gameWrong.status === 200 && gameWrong.data.xp === 1, "error de juego registra intento");
const gameComplete = await user.post("/api/games/complete", { game: "memorama", score: 6, total: 6, seconds: 30 });
ok(gameComplete.status === 200 && gameComplete.data.bonus >= 10, "juego completado con bono");
const bests = await user.get("/api/games/bests");
ok(bests.status === 200 && bests.data.bests.memorama.score === 6, "récords de juegos");
const invalidGame = await user.post("/api/games/attempt", { game: "inventado", medicationId: gameMed.id, correct: true });
ok(invalidGame.status === 400, "juego inválido rechazado");
const survival = await user.post("/api/quiz/start", { mode: "survival" });
ok(survival.status === 200 && survival.data.questions.length === 30, "supervivencia con 30 preguntas");
ok(survival.data.questions.every((q) => ["producto_clave", "clave_producto"].includes(q.type)), "supervivencia usa preguntas estándar");
const survivalAnswer = await user.post("/api/quiz/answer", { sessionId: survival.data.sessionId, idx: 0, selected: 0 });
ok(survivalAnswer.status === 200, "respuesta de supervivencia");
const survivalFinish = await user.post("/api/quiz/finish", { sessionId: survival.data.sessionId });
ok(survivalFinish.status === 200 && survivalFinish.data.result.mode === "survival", "supervivencia finalizada");

console.log("\nEstadísticas y comunidad");
const stats = await user.get("/api/stats");
ok(stats.status === 200 && stats.data.metrics.totalMeds === 63, "estadísticas con 63 claves");
ok(stats.data.metrics.reviews >= 18 && stats.data.metrics.dailyResults === 1, "repasos y reto diario contabilizados");
ok(stats.data.ranks.week >= 1 && stats.data.badges.some((b) => b.earnedAt), "ranking e insignias");
const community = await user.get("/api/community?range=week");
ok(community.status === 200 && community.data.leaderboard.some((e) => e.isMe), "clasificación incluye al usuario");
ok(community.data.weeklyChallenge.progress === 1, "desafío semanal avanza");

console.log("\nPerfil y cierre de sesión");
const profile = await user.patch("/api/auth/profile", { name: "Usuario Actualizado" });
ok(profile.status === 200 && profile.data.user.name === "Usuario Actualizado", "actualizar nombre");
const passwordChange = await user.patch("/api/auth/profile", { currentPassword: "UsuarioSeguro2026!", newPassword: "NuevaClave2026!" });
ok(passwordChange.status === 200, "cambiar contraseña");
const logout = await user.post("/api/auth/logout");
ok(logout.status === 200, "cerrar sesión");
const afterLogout = await user.get("/api/auth/me");
ok(afterLogout.status === 401, "sesión cerrada invalida acceso");

console.log("\nExportación y permisos");
const csv = await admin.get("/api/admin/export.csv");
ok(csv.status === 200 && csv.text.includes("0104") && csv.text.includes("CLAVE"), "exportar CSV");
const overview = await admin.get("/api/admin/overview");
ok(overview.status === 200 && overview.data.medications === 63, "resumen admin tras pruebas", overview.data);

console.log(`\n${passed} pruebas correctas; ${failures.length} fallos.`);
if (failures.length) {
  console.error(failures);
  process.exit(1);
}

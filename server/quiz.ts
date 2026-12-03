import { randomUUID } from "node:crypto";
import { one, run } from "./db.js";
import { recordActivity } from "./activity.js";
import { evaluateBadges, type EarnedBadge } from "./achievements.js";
import { ApiError } from "./http.js";
import { getMedication, getAllMedications, type MedicationDTO } from "./medications.js";
import { scheduleCard } from "./study.js";
import { mexicoDay, nowIso, shiftDay } from "./time.js";

export type QuizMode = "quiz" | "daily" | "timeattack" | "survival";
export type QuestionType = "producto_clave" | "clave_producto" | "clave_presentacion" | "clave_concentracion";
export type ContextKind = "clave" | "ficha" | "texto";

export interface QuizQuestion {
  idx: number;
  type: QuestionType;
  eyebrow: string;
  prompt: string;
  context: string;
  contextKind: ContextKind;
  options: string[];
  correct: number;
  medId: number;
  explanation: string;
}

export type PublicQuestion = Omit<QuizQuestion, "correct" | "explanation">;

interface StoredPayload {
  questions: QuizQuestion[];
  seconds: number;
  day: string;
  expert: boolean;
}

export interface QuizSessionRow {
  id: string;
  user_id: string;
  mode: QuizMode;
  payload: string;
  answers: string;
  score: number;
  total: number;
  xp: number;
  completed_at: string | null;
  created_at: string;
  expires_at: string;
}

export interface ReviewQuestion extends PublicQuestion {
  selected: number | null;
  correctIndex: number;
  isCorrect: boolean;
  explanation: string;
  medication: MedicationDTO | null;
}

export interface QuizResult {
  sessionId: string;
  mode: QuizMode;
  score: number;
  total: number;
  percent: number;
  xp: number;
  bonus: number;
  review: ReviewQuestion[];
  newBadges: EarnedBadge[];
  bestTimeAttack?: number;
  completedAt: string;
}

export interface StartQuizResponse {
  completed: false;
  sessionId: string;
  mode: QuizMode;
  expert: boolean;
  questions: PublicQuestion[];
  total: number;
  seconds: number;
  startedAt: string;
  resumed: boolean;
}

export interface DailyStatus {
  completed: boolean;
  result?: QuizResult;
  nextDay: string;
}

const TYPE_META: Record<QuestionType, { eyebrow: string }> = {
  producto_clave: { eyebrow: "Producto → clave" },
  clave_producto: { eyebrow: "Clave → producto" },
  clave_presentacion: { eyebrow: "Clave → presentación" },
  clave_concentracion: { eyebrow: "Clave → concentración" },
};

const STANDARD_TYPES: QuestionType[] = ["producto_clave", "clave_producto"];
const EXPERT_TYPES: QuestionType[] = ["clave_presentacion", "clave_concentracion"];

function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], rng: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function norm(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function presentationLabel(med: Pick<MedicationDTO, "presentacion" | "cantidad">): string {
  const parts = [med.presentacion, med.cantidad].filter(Boolean);
  return parts.length ? parts.join(" · ") : "No indicada";
}

export function descriptor(med: MedicationDTO): string {
  const parts = [med.nombre];
  if (med.concentracion && !med.concentracion.toLowerCase().startsWith("no aplica")) parts.push(med.concentracion);
  const form = [med.presentacion, med.cantidad].filter(Boolean).join(" · ");
  if (form) parts.push(form);
  return parts.join(" · ");
}

export function fichaText(med: MedicationDTO): string {
  const parts = [`Clave ${med.clave}`, med.nombre];
  if (med.concentracion) parts.push(med.concentracion);
  if (med.presentacion) parts.push(med.presentacion);
  if (med.cantidad) parts.push(med.cantidad);
  return parts.join(" · ");
}

function optionsWithDistractors(
  correct: string,
  pool: string[],
  rng: () => number,
  reject?: (value: string) => boolean,
): { options: string[]; correctIndex: number } | null {
  const seen = new Set([norm(correct)]);
  const distractors: string[] = [];
  for (const value of shuffle(pool, rng)) {
    const key = norm(value);
    if (seen.has(key) || !value.trim() || reject?.(value)) continue;
    seen.add(key);
    distractors.push(value);
    if (distractors.length === 3) break;
  }
  if (distractors.length < 3) return null;
  const options = shuffle([correct, ...distractors], rng);
  return { options, correctIndex: options.indexOf(correct) };
}

/** Evita opciones que parezcan la misma familia (p. ej. SALBUTAMOL y SALBUTAMOL 200 DOSIS). */
function sameFamily(a: string, b: string): boolean {
  const left = norm(a);
  const right = norm(b);
  if (!left || !right) return false;
  return left === right || left.startsWith(`${right} `) || right.startsWith(`${left} `);
}

interface Pools {
  keys: string[];
  descriptors: string[];
  presentations: string[];
  concentrations: string[];
  descriptorCounts: Map<string, number>;
}

function buildPools(meds: MedicationDTO[]): Pools {
  const descriptorCounts = new Map<string, number>();
  for (const med of meds) descriptorCounts.set(descriptor(med), (descriptorCounts.get(descriptor(med)) ?? 0) + 1);
  const unique = (values: string[]) => Array.from(new Set(values.filter(Boolean)));
  return {
    keys: unique(meds.map((m) => m.clave)),
    descriptors: unique(meds.map((m) => descriptor(m))),
    presentations: unique(meds.filter((m) => m.presentacion).map((m) => presentationLabel(m))),
    concentrations: unique(
      meds
        .filter((m) => m.concentracion && !m.concentracion.toLowerCase().startsWith("no aplica"))
        .map((m) => m.concentracion),
    ),
    descriptorCounts,
  };
}

function makeQuestion(
  med: MedicationDTO,
  type: QuestionType,
  pools: Pools,
  rng: () => number,
): QuizQuestion | null {
  let correct: string;
  let pool: string[];
  let prompt: string;
  let context: string;
  let contextKind: ContextKind;
  let explanation: string;

  if (type === "producto_clave") {
    if (pools.keys.length < 4) return null;
    const descriptorText = descriptor(med);
    if ((pools.descriptorCounts.get(descriptorText) ?? 0) > 1) return null;
    correct = med.clave;
    pool = pools.keys;
    prompt = "¿Cuál es la clave de este producto?";
    context = descriptorText;
    contextKind = "ficha";
    explanation = `${descriptorText}. La clave correcta es ${med.clave}.`;
  } else if (type === "clave_producto") {
    if (pools.descriptors.length < 4) return null;
    const descriptorText = descriptor(med);
    if ((pools.descriptorCounts.get(descriptorText) ?? 0) > 1) return null;
    correct = descriptorText;
    pool = pools.descriptors;
    prompt = "¿Qué producto corresponde a esta clave?";
    context = med.clave;
    contextKind = "clave";
    explanation = `La clave ${med.clave} corresponde a ${descriptorText}.`;
  } else if (type === "clave_presentacion") {
    if (!med.presentacion || pools.presentations.length < 4) return null;
    correct = presentationLabel(med);
    pool = pools.presentations;
    prompt = "¿Qué presentación y cantidad corresponden a esta clave?";
    context = med.clave;
    contextKind = "clave";
    explanation = `La clave ${med.clave} corresponde a ${descriptor(med)}.`;
  } else {
    if (!med.concentracion || med.concentracion.toLowerCase().startsWith("no aplica") || pools.concentrations.length < 4) return null;
    correct = med.concentracion;
    pool = pools.concentrations;
    prompt = "¿Qué concentración corresponde a esta clave?";
    context = med.clave;
    contextKind = "clave";
    explanation = `La clave ${med.clave} corresponde a ${descriptor(med)}.`;
  }

  const distractor = optionsWithDistractors(correct, pool, rng);
  if (!distractor) return null;
  return {
    idx: 0,
    type,
    eyebrow: TYPE_META[type].eyebrow,
    prompt,
    context,
    contextKind,
    options: distractor.options,
    correct: distractor.correctIndex,
    medId: med.id,
    explanation,
  };
}

function weightedOrder(meds: MedicationDTO[], rng: () => number, weighted: boolean): MedicationDTO[] {
  const remaining = [...meds];
  const result: MedicationDTO[] = [];
  while (remaining.length) {
    let total = 0;
    const weights = remaining.map((m) => {
      let weight = 1;
      if (weighted) {
        if (m.progress.due && m.progress.status !== "nuevo") weight += 6;
        if (m.progress.errors > 0) weight += Math.min(5, m.progress.errors);
        if (m.progress.status === "nuevo") weight += 2;
        if (m.progress.status === "dominado") weight = Math.max(0.25, weight - 0.5);
      }
      total += weight;
      return weight;
    });
    let target = rng() * total;
    let index = 0;
    for (; index < remaining.length; index++) {
      target -= weights[index];
      if (target <= 0) break;
    }
    if (index >= remaining.length) index = remaining.length - 1;
    result.push(remaining[index]);
    remaining.splice(index, 1);
  }
  return result;
}

export async function buildQuestionsForUser(
  userId: string,
  mode: QuizMode,
  expert = false,
): Promise<{ questions: QuizQuestion[]; seconds: number }> {
  const count = mode === "daily" ? 5 : mode === "timeattack" || mode === "survival" ? 30 : 10;
  const daily = mode === "daily";
  const isExpert = daily ? false : expert;
  const today = mexicoDay();
  const seed = daily ? hashSeed(`mediquiz-daily-${today}`) : Math.floor(Math.random() * 2 ** 32);
  const rng = daily ? mulberry32(seed) : Math.random;
  const meds = (await getAllMedications(userId)).sort((a, b) => a.id - b.id);
  if (meds.length < 4) return { questions: [], seconds: mode === "timeattack" ? 60 : 0 };
  const pools = buildPools(meds);
  const ordered = daily
    ? shuffle(meds, rng)
    : weightedOrder(meds, rng, mode === "quiz" || mode === "timeattack" || mode === "survival");
  const baseTypes = isExpert ? EXPERT_TYPES : STANDARD_TYPES;
  const types = daily ? baseTypes : shuffle(baseTypes, rng);
  const questions: QuizQuestion[] = [];
  for (const med of ordered) {
    if (questions.length >= count) break;
    const preferred = types[questions.length % types.length];
    const typeOrder = [preferred, ...types.filter((t) => t !== preferred)];
    for (const type of typeOrder) {
      const question = makeQuestion(med, type, pools, rng);
      if (question) {
        question.idx = questions.length;
        questions.push(question);
        break;
      }
    }
  }
  return { questions, seconds: mode === "timeattack" ? 60 : 0 };
}

function publicQuestion(q: QuizQuestion): PublicQuestion {
  const { correct: _correct, explanation: _explanation, ...rest } = q;
  return rest;
}

function parsePayload(row: QuizSessionRow): StoredPayload {
  return JSON.parse(row.payload) as StoredPayload;
}

function parseAnswers(row: QuizSessionRow): Record<string, number> {
  return JSON.parse(row.answers) as Record<string, number>;
}

export async function findSession(userId: string, sessionId: string): Promise<QuizSessionRow | undefined> {
  return one<QuizSessionRow>("SELECT * FROM quiz_sessions WHERE id = ? AND user_id = ?", sessionId, userId);
}

function startResponse(row: QuizSessionRow, resumed: boolean): StartQuizResponse {
  const payload = parsePayload(row);
  return {
    completed: false,
    sessionId: row.id,
    mode: row.mode,
    expert: Boolean(payload.expert),
    questions: payload.questions.map(publicQuestion),
    total: payload.questions.length,
    seconds: payload.seconds,
    startedAt: row.created_at,
    resumed,
  };
}

export async function getDailyStatus(userId: string): Promise<DailyStatus> {
  const today = mexicoDay();
  const nextDay = shiftDay(today, 1);
  const result = await one<{ session_id: string | null; score: number; total: number; xp: number }>(
    "SELECT session_id, score, total, xp FROM daily_results WHERE user_id = ? AND day = ?",
    userId,
    today,
  );
  if (result) {
    const row = result.session_id ? await findSession(userId, result.session_id) : undefined;
    if (row) return { completed: true, result: await buildResult(row, []), nextDay };
    return {
      completed: true,
      nextDay,
      result: {
        sessionId: "",
        mode: "daily",
        score: result.score,
        total: result.total,
        percent: result.total ? Math.round((result.score / result.total) * 100) : 0,
        xp: result.xp,
        bonus: 0,
        review: [],
        newBadges: [],
        completedAt: nowIso(),
      },
    };
  }
  return { completed: false, nextDay };
}

export async function startQuiz(userId: string, mode: QuizMode, expert = false): Promise<StartQuizResponse | DailyStatus> {
  const today = mexicoDay();
  const isExpert = mode === "daily" ? false : expert;
  if (mode === "daily") {
    const status = await getDailyStatus(userId);
    if (status.completed) return status;
    const active = await one<QuizSessionRow>(
      `SELECT * FROM quiz_sessions
        WHERE user_id = ? AND mode = 'daily' AND completed_at IS NULL AND expires_at > ?
        ORDER BY created_at DESC LIMIT 1`,
      userId,
      nowIso(),
    );
    if (active && parsePayload(active).day === today) return startResponse(active, true);
  }

  await run("DELETE FROM quiz_sessions WHERE completed_at IS NULL AND expires_at < ?", nowIso());
  const { questions, seconds } = await buildQuestionsForUser(userId, mode, isExpert);
  if (questions.length < 4) {
    throw new ApiError(409, "El catálogo aún no tiene suficientes medicamentos para generar preguntas.", "CATALOG_SHORT");
  }
  const id = randomUUID();
  const created = new Date();
  const payload: StoredPayload = { questions, seconds, day: today, expert: isExpert };
  const expires = new Date(created.getTime() + 4 * 3_600_000);
  await run(
    `INSERT INTO quiz_sessions (id, user_id, mode, payload, answers, score, total, xp, completed_at, created_at, expires_at)
     VALUES (?, ?, ?, ?, '{}', 0, ?, 0, NULL, ?, ?)`,
    id,
    userId,
    mode,
    JSON.stringify(payload),
    questions.length,
    created.toISOString(),
    expires.toISOString(),
  );
  const row = (await findSession(userId, id))!;
  return startResponse(row, false);
}

const CORRECT_XP: Record<QuizMode, number> = { quiz: 10, daily: 12, timeattack: 8, survival: 8 };
const WRONG_XP: Record<QuizMode, number> = { quiz: 2, daily: 2, timeattack: 0, survival: 0 };

export interface AnswerResponse {
  correct: boolean;
  correctIndex: number;
  explanation: string;
  selected: number;
  answeredCount: number;
  total: number;
  score: number;
  xpGained: number;
  medication: MedicationDTO | null;
  newBadges: EarnedBadge[];
  sessionCompleted: boolean;
}

export async function answerQuiz(
  userId: string,
  sessionId: string,
  idx: number,
  selected: number,
  responseMs: number,
): Promise<AnswerResponse> {
  const row = await findSession(userId, sessionId);
  if (!row) throw new ApiError(404, "Sesión no encontrada.", "QUIZ_NOT_FOUND");
  if (row.completed_at) throw new ApiError(409, "Esta sesión ya terminó.", "QUIZ_COMPLETED");
  if (new Date(row.expires_at).getTime() < Date.now()) {
    throw new ApiError(410, "Esta sesión expiró. Inicia una nueva.", "QUIZ_EXPIRED");
  }
  const payload = parsePayload(row);
  if (row.mode === "timeattack" && payload.seconds > 0) {
    const elapsed = (Date.now() - new Date(row.created_at).getTime()) / 1000;
    if (elapsed > payload.seconds + 5) throw new ApiError(410, "Se acabó el tiempo de la ronda.", "TIME_UP");
  }
  const answers = parseAnswers(row);
  const question = payload.questions[idx];
  if (!question) throw new ApiError(400, "Pregunta no válida.", "INVALID_QUESTION");
  if (answers[String(idx)] !== undefined) throw new ApiError(409, "Ya respondiste esta pregunta.", "ALREADY_ANSWERED");
  if (!Number.isInteger(selected) || selected < 0 || selected >= question.options.length) {
    throw new ApiError(400, "Respuesta no válida.", "INVALID_ANSWER");
  }
  const correct = selected === question.correct;
  answers[String(idx)] = selected;
  const xpGained = correct ? CORRECT_XP[row.mode] : WRONG_XP[row.mode];
  const score = row.score + (correct ? 1 : 0);
  await run(
    "UPDATE quiz_sessions SET answers = ?, score = ?, xp = xp + ? WHERE id = ?",
    JSON.stringify(answers),
    score,
    xpGained,
    row.id,
  );
  await run(
    "INSERT INTO attempts (user_id, medication_id, mode, question_type, correct, response_ms, created_at, day) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    userId,
    question.medId,
    row.mode,
    question.type,
    correct ? 1 : 0,
    Math.max(0, Math.min(120_000, Math.round(responseMs))),
    nowIso(),
    mexicoDay(),
  );
  await recordActivity(userId, { reviews: 1, total: 1, correct: correct ? 1 : 0, xp: xpGained });
  await scheduleCard(userId, question.medId, correct ? 2 : 1);
  const newBadges = await evaluateBadges(userId);
  const answeredCount = Object.keys(answers).length;
  let sessionCompleted = false;
  if (answeredCount >= payload.questions.length) {
    const fresh = (await findSession(userId, sessionId))!;
    await completeSession(fresh, userId);
    sessionCompleted = true;
  }
  return {
    correct,
    correctIndex: question.correct,
    explanation: question.explanation,
    selected,
    answeredCount,
    total: payload.questions.length,
    score,
    xpGained,
    medication: (await getMedication(userId, question.medId)) ?? null,
    newBadges,
    sessionCompleted,
  };
}

async function buildResult(row: QuizSessionRow, newBadges: EarnedBadge[]): Promise<QuizResult> {
  const payload = parsePayload(row);
  const answers = parseAnswers(row);
  const review: ReviewQuestion[] = await Promise.all(
    payload.questions.map(async (q) => {
      const selected = answers[String(q.idx)] ?? null;
      return {
        ...publicQuestion(q),
        selected,
        correctIndex: q.correct,
        isCorrect: selected === q.correct,
        explanation: q.explanation,
        medication: (await getMedication(row.user_id, q.medId)) ?? null,
      };
    }),
  );
  const answered = Object.keys(answers).length;
  const percent = row.total ? Math.round((row.score / row.total) * 100) : 0;
  return {
    sessionId: row.id,
    mode: row.mode,
    score: row.score,
    total: row.total,
    percent,
    xp: row.xp,
    bonus: 0,
    review,
    newBadges,
    bestTimeAttack:
      row.mode === "timeattack"
        ? (await one<{ best: number | null }>(
            "SELECT MAX(score) AS best FROM quiz_sessions WHERE user_id = ? AND mode = 'timeattack' AND completed_at IS NOT NULL",
            row.user_id,
          ))?.best ?? row.score
        : undefined,
    completedAt: row.completed_at ?? nowIso(),
  };
}

async function completeSession(row: QuizSessionRow, userId: string): Promise<QuizResult> {
  if (row.completed_at) return buildResult(row, []);
  const payload = parsePayload(row);
  const answers = parseAnswers(row);
  const score = payload.questions.reduce(
    (total, question) => total + (answers[String(question.idx)] === question.correct ? 1 : 0),
    0,
  );
  const percent = row.total ? Math.round((score / row.total) * 100) : 0;
  const alreadyDaily = Boolean(
    await one<{ n: number }>("SELECT 1 AS n FROM daily_results WHERE user_id = ? AND day = ?", userId, payload.day),
  );
  let bonus = 0;
  if (!alreadyDaily) {
    if (row.mode === "daily") bonus = percent >= 80 ? 25 : 10;
    else if ((row.mode === "quiz" || row.mode === "survival") && percent >= 80) bonus = 20;
  }
  const completedAt = nowIso();
  await run(
    "UPDATE quiz_sessions SET score = ?, completed_at = ?, xp = xp + ? WHERE id = ?",
    score,
    completedAt,
    bonus,
    row.id,
  );
  if (row.mode === "daily" && !alreadyDaily) {
    await run(
      "INSERT INTO daily_results (user_id, day, session_id, score, total, xp, created_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING",
      userId,
      payload.day,
      row.id,
      score,
      row.total,
      row.xp + bonus,
      completedAt,
    );
  }
  if (bonus > 0) await recordActivity(userId, { day: payload.day, xp: bonus, total: 0, correct: 0, reviews: 0 });
  const newBadges = await evaluateBadges(userId);
  const updated: QuizSessionRow = {
    ...row,
    score,
    xp: row.xp + bonus,
    completed_at: completedAt,
  };
  const result = await buildResult(updated, newBadges);
  result.bonus = bonus;
  return result;
}

export async function finishQuiz(userId: string, sessionId: string): Promise<QuizResult> {
  const row = await findSession(userId, sessionId);
  if (!row) throw new ApiError(404, "Sesión no encontrada.", "QUIZ_NOT_FOUND");
  return row.completed_at ? buildResult(row, []) : completeSession(row, userId);
}

export async function getDailyRetryInfo(userId: string): Promise<{ completed: boolean; nextDay: string }> {
  const status = await getDailyStatus(userId);
  return { completed: status.completed, nextDay: status.nextDay };
}

import {
  addXp,
  bestsFromState,
  buildDeck,
  getDailyResult,
  getMedicationById,
  getMedicationByClave,
  getStats,
  hydrateMedications,
  queryCatalog,
  recordAttempt,
  recordGameComplete,
  recordReview,
  recordTime,
  saveDailyResult,
  setBestTimeAttack,
  setPerfectQuiz,
  type DeckMode,
} from "./progress";
import { generateQuestions, toPublicQuestion, type InternalQuestion } from "./quiz";
import { mexicoDay, shiftDay } from "./time";
import type {
  AnswerResponse,
  Badge,
  DailyStatus,
  QuizMode,
  QuizResult,
  QuizStart,
  ReviewResponse,
} from "./types";

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, message: string, code = "ERROR", details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

type HttpMethod = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";

interface RequestOptions {
  method?: HttpMethod;
  body?: unknown;
  signal?: AbortSignal;
}

interface LocalSession {
  id: string;
  mode: QuizMode;
  expert: boolean;
  day: string;
  seconds: number;
  questions: InternalQuestion[];
  answers: Record<string, number>;
  xp: number;
  createdAt: string;
  result?: QuizResult;
}

const sessions = new Map<string, LocalSession>();

function publicQuestions(session: LocalSession) {
  return session.questions.map(toPublicQuestion);
}

function startResponse(session: LocalSession): QuizStart {
  return {
    completed: false,
    sessionId: session.id,
    mode: session.mode,
    expert: session.expert,
    questions: publicQuestions(session),
    total: session.questions.length,
    seconds: session.seconds,
    startedAt: session.createdAt,
    resumed: false,
  };
}

function nextDay(): string {
  return shiftDay(mexicoDay(), 1);
}

function buildResult(session: LocalSession, newBadges: Badge[]): QuizResult {
  const score = session.questions.reduce(
    (total, question) => total + (session.answers[String(question.idx)] === question.correct ? 1 : 0),
    0,
  );
  const total = session.questions.length;
  const answered = Object.keys(session.answers).length;
  const review = session.questions.map((question) => {
    const selected = session.answers[String(question.idx)] ?? null;
    return {
      ...toPublicQuestion(question),
      selected,
      correctIndex: question.correct,
      isCorrect: selected === question.correct,
      explanation: question.explanation,
      medication: getMedicationById(question.medId) ?? null,
    };
  });
  const bonus = session.result?.bonus ?? 0;
  return {
    sessionId: session.id,
    mode: session.mode,
    score,
    total,
    percent: total ? Math.round((score / total) * 100) : 0,
    xp: session.xp + bonus,
    bonus,
    review,
    newBadges,
    bestTimeAttack: session.mode === "timeattack" ? getStats().metrics.bestTimeAttack : undefined,
    completedAt: session.result?.completedAt ?? new Date().toISOString(),
    answered,
  } as QuizResult;
}

function completeSession(session: LocalSession): QuizResult {
  if (session.result) return session.result;
  const score = session.questions.reduce(
    (total, question) => total + (session.answers[String(question.idx)] === question.correct ? 1 : 0),
    0,
  );
  const percent = session.questions.length ? Math.round((score / session.questions.length) * 100) : 0;
  let bonus = 0;
  if (session.mode === "daily") bonus = percent >= 80 ? 25 : 10;
  else if ((session.mode === "quiz" || session.mode === "survival") && percent >= 80) bonus = 20;
  const completionBadges: Badge[] = [];
  if (bonus > 0) completionBadges.push(...addXp(bonus, session.day));
  if (session.mode === "timeattack") completionBadges.push(...setBestTimeAttack(score));
  if (session.mode === "quiz" && session.questions.length >= 10 && score === session.questions.length) completionBadges.push(...setPerfectQuiz());
  const partial: QuizResult = buildResult(session, completionBadges);
  const result = { ...partial, bonus, xp: session.xp + bonus, newBadges: completionBadges };
  session.result = result;
  if (session.mode === "daily") saveDailyResult(session.day, result);
  return result;
}

function startQuiz(mode: QuizMode, expert = false): QuizStart | DailyStatus {
  const day = mexicoDay();
  if (mode === "daily") {
    const completed = getDailyResult(day);
    if (completed) return { completed: true, result: completed, nextDay: nextDay() };
  }
  const meds = hydrateMedications();
  const generated = generateQuestions(meds, mode, mode === "daily" ? false : expert);
  if (generated.questions.length < 4) {
    throw new ApiError(409, "El catálogo aún no tiene suficientes medicamentos para generar preguntas.", "CATALOG_SHORT");
  }
  const id = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
  const session: LocalSession = {
    id,
    mode,
    expert: mode === "daily" ? false : expert,
    day,
    seconds: generated.seconds,
    questions: generated.questions,
    answers: {},
    xp: 0,
    createdAt: new Date().toISOString(),
  };
  sessions.set(id, session);
  return startResponse(session);
}

function answerQuiz(sessionId: string, idx: number, selected: number, responseMs: number): AnswerResponse {
  const session = sessions.get(sessionId);
  if (!session) throw new ApiError(404, "Sesión no encontrada.", "QUIZ_NOT_FOUND");
  if (session.result) throw new ApiError(409, "La sesión ya terminó.", "QUIZ_FINISHED");
  const question = session.questions[idx];
  if (!question) throw new ApiError(400, "Pregunta no válida.", "INVALID_QUESTION");
  if (session.answers[String(idx)] !== undefined) throw new ApiError(409, "Ya respondiste esta pregunta.", "ALREADY_ANSWERED");
  if (!Number.isInteger(selected) || selected < 0 || selected >= question.options.length) {
    throw new ApiError(400, "Respuesta no válida.", "INVALID_ANSWER");
  }
  const correct = selected === question.correct;
  const xpGained = correct
    ? session.mode === "daily" ? 12 : session.mode === "quiz" ? 10 : 8
    : session.mode === "timeattack" || session.mode === "survival" ? 0 : 2;
  session.answers[String(idx)] = selected;
  session.xp += xpGained;
  const medication = getMedicationById(question.medId);
  const attempt = medication
    ? recordAttempt({
        clave: medication.clave,
        correct,
        xp: xpGained,
        mode: session.mode,
        questionType: question.type,
        responseMs,
        at: new Date().toISOString(),
      })
    : { xp: 0, newBadges: [] };
  const answered = Object.keys(session.answers).length;
  const completed = answered >= session.questions.length;
  if (completed) {
    const result = completeSession(session);
    session.result = result;
  }
  return {
    correct,
    correctIndex: question.correct,
    explanation: question.explanation,
    selected,
    answeredCount: answered,
    total: session.questions.length,
    score: session.questions.reduce((total, q) => total + (session.answers[String(q.idx)] === q.correct ? 1 : 0), 0),
    xpGained,
    medication: medication ?? null,
    newBadges: attempt.newBadges,
    sessionCompleted: completed,
  };
}

function finishQuiz(sessionId: string): QuizResult {
  const session = sessions.get(sessionId);
  if (!session) throw new ApiError(404, "Sesión no encontrada.", "QUIZ_NOT_FOUND");
  return session.result ?? completeSession(session);
}

function parseQuery(path: string): { pathname: string; params: URLSearchParams } {
  const url = new URL(path, "https://mediquiz.local");
  return { pathname: url.pathname, params: url.searchParams };
}

function asRecord(body: unknown): Record<string, unknown> {
  return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
}

async function localRequest<T>(path: string, options: RequestOptions): Promise<T> {
  const { pathname, params } = parseQuery(path);
  const method = options.method ?? "GET";
  const body = asRecord(options.body);

  if (method === "GET" && pathname === "/api/medications") {
    return queryCatalog({
      q: params.get("q") ?? "",
      filter: (params.get("filter") ?? "todos") as "todos" | "dominado" | "aprendiendo" | "nuevo" | "pendiente",
      sort: (params.get("sort") ?? "nombre") as "nombre" | "clave" | "errores",
      page: Number(params.get("page") ?? 1),
      pageSize: Number(params.get("pageSize") ?? 24),
    }) as T;
  }
  if (method === "GET" && pathname.startsWith("/api/medications/")) {
    const id = Number(pathname.split("/").pop());
    const medication = getMedicationById(id);
    if (!medication) throw new ApiError(404, "Medicamento no encontrado.", "NOT_FOUND");
    return { medication } as T;
  }
  if (method === "GET" && pathname === "/api/study/deck") {
    return buildDeck({
      mode: (params.get("mode") ?? "mixto") as DeckMode,
      source: (params.get("source") ?? "smart") as "smart" | "due" | "weak" | "nuevo" | "todos",
      limit: Number(params.get("limit") ?? 10),
    }) as T;
  }
  if (method === "POST" && pathname === "/api/study/review") {
    const medication = getMedicationById(Number(body.medicationId));
    if (!medication) throw new ApiError(404, "Medicamento no encontrado.", "NOT_FOUND");
    return recordReview(medication.clave, Number(body.grade) as 1 | 2 | 3, String(body.mode) as "clave" | "producto" | "experto_presentacion" | "experto_concentracion") as ReviewResponse as T;
  }
  if (method === "POST" && pathname === "/api/activity/time") {
    recordTime(Number(body.seconds) || 0);
    return { ok: true } as T;
  }
  if (method === "GET" && pathname === "/api/stats") return getStats() as T;
  if (method === "POST" && pathname === "/api/quiz/start") {
    return startQuiz(String(body.mode) as QuizMode, Boolean(body.expert)) as T;
  }
  if (method === "POST" && pathname === "/api/quiz/answer") {
    return answerQuiz(String(body.sessionId), Number(body.idx), Number(body.selected), Number(body.responseMs) || 0) as T;
  }
  if (method === "POST" && pathname === "/api/quiz/finish") {
    return { result: finishQuiz(String(body.sessionId)) } as T;
  }
  if (method === "GET" && pathname === "/api/quiz/daily-status") {
    const result = getDailyResult(mexicoDay());
    return (result ? { completed: true, result, nextDay: nextDay() } : { completed: false, nextDay: nextDay() }) as T;
  }
  if (method === "POST" && pathname === "/api/games/attempt") {
    const medication = getMedicationById(Number(body.medicationId));
    if (!medication) throw new ApiError(404, "Medicamento no encontrado.", "NOT_FOUND");
    const correct = Boolean(body.correct);
    const attempt = recordAttempt({
      clave: medication.clave,
      correct,
      xp: correct ? 8 : 1,
      mode: `juego:${String(body.game)}`,
      questionType: String(body.game),
      responseMs: Number(body.responseMs) || 0,
      at: new Date().toISOString(),
    });
    return { xp: attempt.xp, newBadges: attempt.newBadges, medication } as T;
  }
  if (method === "POST" && pathname === "/api/games/complete") {
    const score = Number(body.score) || 0;
    const total = Number(body.total) || 1;
    const seconds = Number(body.seconds) || 0;
    const bonus = total ? (score / total >= 0.8 ? 20 : 10) : 10;
    const completed = recordGameComplete(String(body.game), score, total, seconds, bonus);
    return { bonus, best: completed.best, newBadges: completed.newBadges, totalXp: bonus } as T;
  }
  if (method === "GET" && pathname === "/api/games/bests") {
    return { bests: bestsFromState() } as T;
  }
  throw new ApiError(404, "Este recurso no está disponible en la versión estática.", "STATIC_NOT_FOUND");
}

export const api = {
  get: <T>(path: string, _signal?: AbortSignal) => localRequest<T>(path, { method: "GET" }),
  post: <T>(path: string, body?: unknown) => localRequest<T>(path, { method: "POST", body }),
  patch: <T>(path: string, body?: unknown) => localRequest<T>(path, { method: "PATCH", body }),
  del: <T>(path: string) => localRequest<T>(path, { method: "DELETE" }),
  upload: <T>(path: string, _form: FormData): Promise<T> =>
    Promise.reject(new ApiError(404, "La importación no está disponible en la versión estática.", "STATIC_NOT_FOUND")),
};

export function qs(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

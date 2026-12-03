import { RAW_CATALOG, warningsFor } from "./catalog";
import { evaluateBadges, getBadges, type EarnedBadge, type Metrics } from "./badges";
import { levelInfo } from "./level";
import { applyGrade, gradeXp, type Grade, type LocalCard } from "./srs";
import { lastNDays, mexicoDay, nowIso, shortDayLabel, shiftDay, startOfWeek } from "./time";
import type {
  Badge,
  CatalogResponse,
  DeckCard,
  DeckResponse,
  DeckSource,
  ErrorRow,
  Medication,
  QuizResult,
  ReviewResponse,
  Stats,
  User,
} from "./types";

export type DeckMode = "clave" | "producto" | "mixto" | "experto_presentacion" | "experto_concentracion" | "experto_mixto";
export type CardMode = "clave" | "producto" | "experto_presentacion" | "experto_concentracion";

export interface AttemptRecord {
  clave: string;
  mode: string;
  questionType: string;
  correct: boolean;
  responseMs: number;
  at: string;
  day: string;
}

export interface DailyRecord {
  seconds: number;
  reviews: number;
  correct: number;
  total: number;
  xp: number;
}

interface Lifetime {
  attempts: number;
  correct: number;
  distinct: Record<string, true>;
  xp: number;
  perfectQuiz: boolean;
  bestTimeAttack: number;
  dailyResults: number;
}

export interface StoredState {
  version: 1;
  createdAt: string;
  profile: { name: string };
  cards: Record<string, LocalCard>;
  attempts: AttemptRecord[];
  daily: Record<string, DailyRecord>;
  errors: Record<string, { count: number; lastAt: string }>;
  lifetime: Lifetime;
  badges: Record<string, string>;
  dailyResults: Record<string, QuizResult>;
  games: Record<string, { best: number; plays: number }>;
  settings: { sound: boolean };
}

const STORAGE_KEY = "mediquiz:local:v1";
const MAX_ATTEMPTS = 1000;

function emptyState(): StoredState {
  return {
    version: 1,
    createdAt: nowIso(),
    profile: { name: "Estudiante" },
    cards: {},
    attempts: [],
    daily: {},
    errors: {},
    lifetime: {
      attempts: 0,
      correct: 0,
      distinct: {},
      xp: 0,
      perfectQuiz: false,
      bestTimeAttack: 0,
      dailyResults: 0,
    },
    badges: {},
    dailyResults: {},
    games: {},
    settings: { sound: true },
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function sanitize(raw: unknown): StoredState {
  if (!isObject(raw) || raw.version !== 1) return emptyState();
  const base = emptyState();
  const state: StoredState = {
    ...base,
    createdAt: typeof raw.createdAt === "string" ? raw.createdAt : base.createdAt,
    profile: isObject(raw.profile) && typeof raw.profile.name === "string" ? { name: raw.profile.name } : base.profile,
    cards: {},
    attempts: [],
    daily: {},
    errors: {},
    lifetime: { ...base.lifetime, ...(isObject(raw.lifetime) ? raw.lifetime : {}) },
    badges: {},
    dailyResults: {},
    games: {},
    settings: { sound: true },
  };
  if (isObject(raw.cards)) {
    for (const [key, value] of Object.entries(raw.cards)) {
      if (!isObject(value)) continue;
      if (
        typeof value.ease === "number" &&
        typeof value.intervalDays === "number" &&
        typeof value.reps === "number" &&
        typeof value.lapses === "number" &&
        typeof value.dueAt === "string" &&
        typeof value.firstSeenAt === "string"
      ) {
        state.cards[key] = {
          ease: value.ease,
          intervalDays: value.intervalDays,
          reps: value.reps,
          lapses: value.lapses,
          dueAt: value.dueAt,
          lastGrade: typeof value.lastGrade === "number" ? value.lastGrade : null,
          lastReviewedAt: typeof value.lastReviewedAt === "string" ? value.lastReviewedAt : null,
          firstSeenAt: value.firstSeenAt,
          errors: typeof value.errors === "number" ? value.errors : 0,
        };
      }
    }
  }
  if (Array.isArray(raw.attempts)) {
    state.attempts = raw.attempts
      .filter((attempt): attempt is AttemptRecord => isObject(attempt) && typeof attempt.clave === "string")
      .slice(0, MAX_ATTEMPTS);
  }
  if (isObject(raw.daily)) {
    for (const [day, value] of Object.entries(raw.daily)) {
      if (!isObject(value)) continue;
      state.daily[day] = {
        seconds: Number(value.seconds) || 0,
        reviews: Number(value.reviews) || 0,
        correct: Number(value.correct) || 0,
        total: Number(value.total) || 0,
        xp: Number(value.xp) || 0,
      };
    }
  }
  if (isObject(raw.errors)) {
    for (const [key, value] of Object.entries(raw.errors)) {
      if (!isObject(value)) continue;
      state.errors[key] = { count: Number(value.count) || 0, lastAt: typeof value.lastAt === "string" ? value.lastAt : "" };
    }
  }
  if (isObject(raw.badges)) {
    for (const [key, value] of Object.entries(raw.badges)) if (typeof value === "string") state.badges[key] = value;
  }
  if (isObject(raw.dailyResults)) {
    for (const [day, value] of Object.entries(raw.dailyResults)) {
      if (isObject(value) && typeof value.total === "number") state.dailyResults[day] = value as unknown as QuizResult;
    }
  }
  if (isObject(raw.games)) {
    for (const [game, value] of Object.entries(raw.games)) {
      if (isObject(value)) state.games[game] = { best: Number(value.best) || 0, plays: Number(value.plays) || 0 };
    }
  }
  if (isObject(raw.settings)) state.settings.sound = raw.settings.sound !== false;
  const lifetime = state.lifetime;
  lifetime.attempts = Math.max(0, Number(lifetime.attempts) || 0);
  lifetime.correct = Math.max(0, Number(lifetime.correct) || 0);
  lifetime.distinct = isObject(lifetime.distinct) ? (lifetime.distinct as Record<string, true>) : {};
  lifetime.xp = Math.max(0, Number(lifetime.xp) || 0);
  lifetime.perfectQuiz = Boolean(lifetime.perfectQuiz);
  lifetime.bestTimeAttack = Math.max(0, Number(lifetime.bestTimeAttack) || 0);
  lifetime.dailyResults = Math.max(0, Number(lifetime.dailyResults) || 0);
  return state;
}

function storage(): Storage | null {
  try {
    return typeof globalThis !== "undefined" && globalThis.localStorage ? globalThis.localStorage : null;
  } catch {
    return null;
  }
}

function loadState(): StoredState {
  const store = storage();
  if (!store) return emptyState();
  const raw = store.getItem(STORAGE_KEY);
  if (!raw) return emptyState();
  try {
    return sanitize(JSON.parse(raw));
  } catch {
    store.setItem(`${STORAGE_KEY}:corrupt`, raw);
    return emptyState();
  }
}

let state = loadState();
const listeners = new Set<() => void>();

export function getState(): StoredState {
  return state;
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function persist(next: StoredState): void {
  state = next;
  const store = storage();
  try {
    store?.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // El progreso sigue en memoria si el navegador bloquea localStorage.
  }
  for (const listener of listeners) listener();
}

function mutate(fn: (draft: StoredState) => void): void {
  const draft = JSON.parse(JSON.stringify(state)) as StoredState;
  fn(draft);
  persist(draft);
}

export function defaultCard(clave: string, at = nowIso()): LocalCard {
  return {
    ease: 2.5,
    intervalDays: 0,
    reps: 0,
    lapses: 0,
    dueAt: at,
    lastGrade: null,
    lastReviewedAt: null,
    firstSeenAt: at,
    errors: 0,
  };
}

export function hydrateMedications(source = state): Medication[] {
  const now = Date.now();
  return RAW_CATALOG.map((raw, index) => {
    const card = source.cards[raw.clave];
    const mastered = Boolean(card && card.intervalDays >= 7 && card.reps >= 3);
    const status = mastered ? "dominado" : card ? "aprendiendo" : "nuevo";
    return {
      id: index + 1,
      clave: raw.clave,
      nombre: raw.nombre,
      concentracion: raw.concentracion,
      presentacion: raw.presentacion,
      cantidad: raw.cantidad,
      presentacionOriginal: raw.presentacionOriginal,
      fuente: raw.fuente,
      fuenteUrl: raw.fuenteUrl,
      verificado: Boolean(raw.verificado),
      notaDatos: raw.notaDatos,
      createdAt: source.createdAt,
      updatedAt: source.createdAt,
      progress: {
        status,
        dueAt: card?.dueAt ?? null,
        due: Boolean(card && new Date(card.dueAt).getTime() <= now),
        reps: card?.reps ?? 0,
        intervalDays: card?.intervalDays ?? 0,
        errors: source.errors[raw.clave]?.count ?? 0,
        lastReviewedAt: card?.lastReviewedAt ?? null,
      },
      warnings: warningsFor(raw),
    };
  });
}

export function getMedicationByClave(clave: string, source = state): Medication | undefined {
  return hydrateMedications(source).find((med) => med.clave === clave);
}

export function getMedicationById(id: number, source = state): Medication | undefined {
  return hydrateMedications(source).find((med) => med.id === id);
}

export function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function queryCatalog(query: {
  q?: string;
  filter?: "todos" | "dominado" | "aprendiendo" | "nuevo" | "pendiente";
  sort?: "nombre" | "clave" | "errores";
  page?: number;
  pageSize?: number;
}): CatalogResponse {
  const allMeds = hydrateMedications();
  const counts = {
    todos: allMeds.length,
    dominado: allMeds.filter((m) => m.progress.status === "dominado").length,
    aprendiendo: allMeds.filter((m) => m.progress.status === "aprendiendo").length,
    nuevo: allMeds.filter((m) => m.progress.status === "nuevo").length,
    pendiente: allMeds.filter((m) => m.progress.status !== "dominado").length,
  };
  const terms = normalize(query.q ?? "").split(/\s+/).filter(Boolean);
  let items = allMeds;
  if (terms.length) {
    items = items.filter((med) => {
      const haystack = normalize([med.clave, med.nombre, med.concentracion, med.presentacion, med.cantidad].join(" "));
      return terms.every((term) => haystack.includes(term));
    });
  }
  const filter = query.filter ?? "todos";
  if (filter !== "todos") {
    items = items.filter((med) => (filter === "pendiente" ? med.progress.status !== "dominado" : med.progress.status === filter));
  }
  const sort = query.sort ?? "nombre";
  items = [...items].sort((a, b) => {
    if (sort === "clave") return a.clave.localeCompare(b.clave, "es", { numeric: true });
    if (sort === "errores") return b.progress.errors - a.progress.errors || a.nombre.localeCompare(b.nombre, "es");
    return a.nombre.localeCompare(b.nombre, "es", { sensitivity: "base" }) || a.clave.localeCompare(b.clave, "es", { numeric: true });
  });
  const total = items.length;
  const pageSize = Math.min(100, Math.max(6, query.pageSize ?? 24));
  const page = Math.max(1, query.page ?? 1);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const start = (page - 1) * pageSize;
  return { items: items.slice(start, start + pageSize), total, page, pageSize, pages, counts };
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function buildDeck(input: {
  mode: DeckMode;
  source: DeckSource;
  limit: number;
}): DeckResponse {
  const limit = Math.min(40, Math.max(1, input.limit));
  const base = hydrateMedications();
  const allMeds =
    input.mode === "experto_concentracion"
      ? base.filter((m) => m.concentracion && !m.concentracion.toLowerCase().startsWith("no aplica"))
      : input.mode === "experto_presentacion" || input.mode === "experto_mixto"
        ? base.filter((m) => m.presentacion)
        : base;
  const due = allMeds.filter((m) => m.progress.due && m.progress.status !== "nuevo");
  const weak = allMeds.filter((m) => m.progress.errors > 0).sort((a, b) => b.progress.errors - a.progress.errors);
  const fresh = allMeds.filter((m) => m.progress.status === "nuevo");
  const rest = allMeds.filter((m) => !m.progress.due && m.progress.status !== "nuevo" && m.progress.errors === 0);
  const dueIds = new Set(due.map((m) => m.id));
  const weakRest = weak.filter((m) => !dueIds.has(m.id));
  const weakIds = new Set(weakRest.map((m) => m.id));
  const freshRest = fresh.filter((m) => !dueIds.has(m.id) && !weakIds.has(m.id));
  const selectedIds = new Set([...due, ...weakRest, ...freshRest].map((m) => m.id));
  const restFinal = rest.filter((m) => !selectedIds.has(m.id));

  let pool: Medication[];
  let reasonMap: Map<number, DeckCard["reason"]>;
  if (input.source === "due") {
    pool = shuffle(due);
    reasonMap = new Map(due.map((m) => [m.id, "repaso"]));
  } else if (input.source === "weak") {
    pool = shuffle(weak).sort((a, b) => b.progress.errors - a.progress.errors);
    reasonMap = new Map(pool.map((m) => [m.id, "confuso"]));
  } else if (input.source === "nuevo") {
    pool = shuffle(fresh);
    reasonMap = new Map(pool.map((m) => [m.id, "nuevo"]));
  } else if (input.source === "todos") {
    pool = shuffle(allMeds);
    reasonMap = new Map(pool.map((m) => [m.id, m.progress.status === "nuevo" ? "nuevo" : "practica"]));
  } else {
    pool = [...shuffle(due), ...shuffle(weakRest), ...shuffle(freshRest), ...shuffle(restFinal)];
    reasonMap = new Map<number, DeckCard["reason"]>();
    for (const m of due) reasonMap.set(m.id, "repaso");
    for (const m of weakRest) reasonMap.set(m.id, "confuso");
    for (const m of freshRest) reasonMap.set(m.id, "nuevo");
    for (const m of restFinal) reasonMap.set(m.id, "practica");
  }

  const cards: DeckCard[] = [];
  for (const med of pool.slice(0, limit)) {
    let mode: CardMode;
    if (input.mode === "mixto") {
      mode = Math.random() < 0.5 ? "clave" : "producto";
    } else if (input.mode === "experto_mixto") {
      const canConcentration = Boolean(med.concentracion && !med.concentracion.toLowerCase().startsWith("no aplica"));
      const options: CardMode[] = canConcentration ? ["experto_presentacion", "experto_concentracion"] : ["experto_presentacion"];
      mode = options[Math.floor(Math.random() * options.length)];
    } else {
      mode = input.mode;
    }
    cards.push({ mode, med, reason: reasonMap.get(med.id) ?? "practica" });
  }
  if (input.mode === "mixto" || input.mode === "experto_mixto") {
    const allowed: CardMode[] = input.mode === "mixto" ? ["clave", "producto"] : ["experto_presentacion", "experto_concentracion"];
    for (let i = 0; i < cards.length; i++) {
      if (i >= 2 && cards[i].mode === cards[i - 1].mode && cards[i].mode === cards[i - 2].mode) {
        const replacement = allowed.find((mode) => mode !== cards[i].mode);
        if (replacement) cards[i].mode = replacement;
      }
    }
  }
  return {
    cards,
    counts: { available: allMeds.length, due: due.length, new: fresh.length, weak: weak.length },
  };
}

interface OutcomeInput {
  clave: string;
  correct: boolean;
  xp: number;
  mode: string;
  questionType: string;
  responseMs?: number;
  grade?: Grade;
  at?: string;
}

function metricsFor(source: StoredState): Metrics {
  const cards = Object.values(source.cards);
  const started = cards.length;
  const mastered = cards.filter((card) => card.intervalDays >= 7 && card.reps >= 3).length;
  const days = Object.keys(source.daily).filter((day) => (source.daily[day]?.reviews ?? 0) > 0 || (source.daily[day]?.seconds ?? 0) > 0).sort();
  const today = mexicoDay();
  const set = new Set(days);
  let cursor = today;
  if (!set.has(today)) cursor = shiftDay(today, -1);
  let streak = 0;
  while (set.has(cursor)) {
    streak++;
    cursor = shiftDay(cursor, -1);
  }
  let longest = 0;
  let run = 0;
  let previous = "";
  for (const day of days) {
    const current = new Date(`${day}T00:00:00Z`).getTime();
    const prev = previous ? new Date(`${previous}T00:00:00Z`).getTime() : 0;
    run = previous && current - prev === 86_400_000 ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = day;
  }
  const weekStart = startOfWeek(today);
  return {
    totalMeds: RAW_CATALOG.length,
    started,
    mastered,
    learning: Math.max(0, started - mastered),
    untracked: Math.max(0, RAW_CATALOG.length - started),
    totalAttempts: source.lifetime.attempts,
    correctAttempts: source.lifetime.correct,
    distinctMeds: Object.keys(source.lifetime.distinct).length,
    accuracy: source.lifetime.attempts ? Math.round((source.lifetime.correct / source.lifetime.attempts) * 100) : 0,
    reviews: source.lifetime.attempts,
    seconds: Object.values(source.daily).reduce((sum, day) => sum + day.seconds, 0),
    streak,
    longestStreak: longest,
    activeDays: days.length,
    dailyResults: Object.keys(source.dailyResults).length,
    bestTimeAttack: source.lifetime.bestTimeAttack,
    perfectQuiz: source.lifetime.perfectQuiz,
    xpWeek: Object.entries(source.daily).filter(([day]) => day >= weekStart).reduce((sum, [, value]) => sum + value.xp, 0),
    xpTotal: source.lifetime.xp,
  };
}

export function getMetrics(source = state): Metrics {
  return metricsFor(source);
}

function recordOutcome(input: OutcomeInput): { xp: number; newBadges: Badge[] } {
  let newBadges: Badge[] = [];
  let xp = input.xp;
  mutate((draft) => {
    const at = input.at ?? nowIso();
    const day = mexicoDay(at);
    const prior = draft.cards[input.clave] ?? defaultCard(input.clave, at);
    const grade = input.grade ?? (input.correct ? 2 : 1);
    const graded = applyGrade(prior, grade, new Date(at));
    draft.cards[input.clave] = {
      ...graded,
      lastGrade: grade,
      lastReviewedAt: at,
      firstSeenAt: prior.firstSeenAt,
      errors: prior.errors + (input.correct ? 0 : 1),
    };
    draft.lifetime.attempts += 1;
    if (input.correct) draft.lifetime.correct += 1;
    draft.lifetime.distinct[input.clave] = true;
    draft.lifetime.xp += xp;
    const daily = draft.daily[day] ?? { seconds: 0, reviews: 0, correct: 0, total: 0, xp: 0 };
    daily.reviews += 1;
    daily.total += 1;
    daily.correct += input.correct ? 1 : 0;
    daily.xp += xp;
    draft.daily[day] = daily;
    if (!input.correct) {
      const error = draft.errors[input.clave] ?? { count: 0, lastAt: "" };
      error.count += 1;
      error.lastAt = at;
      draft.errors[input.clave] = error;
    }
    draft.attempts.unshift({
      clave: input.clave,
      mode: input.mode,
      questionType: input.questionType,
      correct: input.correct,
      responseMs: Math.max(0, Math.min(120_000, Math.round(input.responseMs ?? 0))),
      at,
      day,
    });
    draft.attempts = draft.attempts.slice(0, MAX_ATTEMPTS);
    const evaluated = evaluateBadges(metricsFor(draft), draft.badges);
    draft.badges = { ...draft.badges, ...Object.fromEntries(evaluated.newlyEarned.map((badge) => [badge.id, badge.earnedAt ?? at])) };
    newBadges = evaluated.newlyEarned;
  });
  return { xp, newBadges };
}

export function recordAttempt(input: Omit<OutcomeInput, "grade">): { xp: number; newBadges: Badge[] } {
  return recordOutcome(input);
}

export function recordReview(clave: string, grade: Grade, mode: CardMode): ReviewResponse {
  const xp = gradeXp(grade);
  const outcome = recordOutcome({ clave, correct: grade === 3, xp, mode: "flashcard", questionType: mode, grade });
  const card = state.cards[clave];
  return {
    state: {
      dueAt: card?.dueAt ?? nowIso(),
      intervalDays: card?.intervalDays ?? 0,
      reps: card?.reps ?? 0,
      lapses: card?.lapses ?? 0,
      ease: card?.ease ?? 2.5,
    },
    mastered: Boolean(card && card.intervalDays >= 7 && card.reps >= 3),
    xp: outcome.xp,
    nextDueAt: card?.dueAt ?? nowIso(),
    newBadges: outcome.newBadges,
  };
}

export function recordTime(seconds: number): void {
  mutate((draft) => {
    const day = mexicoDay();
    const daily = draft.daily[day] ?? { seconds: 0, reviews: 0, correct: 0, total: 0, xp: 0 };
    daily.seconds += Math.max(1, Math.min(120, Math.round(seconds)));
    draft.daily[day] = daily;
    const evaluated = evaluateBadges(metricsFor(draft), draft.badges);
    draft.badges = { ...draft.badges, ...Object.fromEntries(evaluated.newlyEarned.map((badge) => [badge.id, badge.earnedAt ?? nowIso()])) };
  });
}

export function addXp(xp: number, day = mexicoDay()): Badge[] {
  if (xp <= 0) return [];
  let newlyEarned: Badge[] = [];
  mutate((draft) => {
    draft.lifetime.xp += xp;
    const daily = draft.daily[day] ?? { seconds: 0, reviews: 0, correct: 0, total: 0, xp: 0 };
    daily.xp += xp;
    draft.daily[day] = daily;
    const evaluated = evaluateBadges(metricsFor(draft), draft.badges);
    draft.badges = { ...draft.badges, ...Object.fromEntries(evaluated.newlyEarned.map((badge) => [badge.id, badge.earnedAt ?? nowIso()])) };
    newlyEarned = evaluated.newlyEarned;
  });
  return newlyEarned;
}

export function recordGameComplete(game: string, score: number, total: number, seconds: number, bonus: number): { best: number; newBadges: Badge[] } {
  let best = score;
  let newBadges: Badge[] = [];
  mutate((draft) => {
    const day = mexicoDay();
    const current = draft.games[game] ?? { best: 0, plays: 0 };
    best = Math.max(current.best, score);
    draft.games[game] = { best, plays: current.plays + 1 };
    if (game === "supervivencia" || game === "contrarreloj") {
      draft.lifetime.bestTimeAttack = Math.max(draft.lifetime.bestTimeAttack, score);
    }
    if (bonus > 0) {
      draft.lifetime.xp += bonus;
      const daily = draft.daily[day] ?? { seconds: 0, reviews: 0, correct: 0, total: 0, xp: 0 };
      daily.xp += bonus;
      daily.seconds += Math.max(0, Math.min(1800, Math.round(seconds)));
      draft.daily[day] = daily;
    }
    const evaluated = evaluateBadges(metricsFor(draft), draft.badges);
    draft.badges = { ...draft.badges, ...Object.fromEntries(evaluated.newlyEarned.map((badge) => [badge.id, badge.earnedAt ?? nowIso()])) };
    newBadges = evaluated.newlyEarned;
  });
  return { best, newBadges };
}

export function saveDailyResult(day: string, result: QuizResult): void {
  mutate((draft) => {
    if (!draft.dailyResults[day]) draft.lifetime.dailyResults += 1;
    draft.dailyResults[day] = result;
  });
}

export function getDailyResult(day: string): QuizResult | undefined {
  return state.dailyResults[day];
}

export function setBestTimeAttack(score: number): Badge[] {
  let newlyEarned: Badge[] = [];
  mutate((draft) => {
    draft.lifetime.bestTimeAttack = Math.max(draft.lifetime.bestTimeAttack, score);
    const evaluated = evaluateBadges(metricsFor(draft), draft.badges);
    draft.badges = { ...draft.badges, ...Object.fromEntries(evaluated.newlyEarned.map((badge) => [badge.id, badge.earnedAt ?? nowIso()])) };
    newlyEarned = evaluated.newlyEarned;
  });
  return newlyEarned;
}

export function setPerfectQuiz(): Badge[] {
  let newlyEarned: Badge[] = [];
  mutate((draft) => {
    draft.lifetime.perfectQuiz = true;
    const evaluated = evaluateBadges(metricsFor(draft), draft.badges);
    draft.badges = { ...draft.badges, ...Object.fromEntries(evaluated.newlyEarned.map((badge) => [badge.id, badge.earnedAt ?? nowIso()])) };
    newlyEarned = evaluated.newlyEarned;
  });
  return newlyEarned;
}

export function getBadgesFromState(source = state): EarnedBadge[] {
  return getBadges(source.badges);
}

export function getStats(source = state): Stats {
  const metrics = metricsFor(source);
  const days = lastNDays(7, mexicoDay());
  const weekly = days.map((day) => {
    const value = source.daily[day];
    return {
      day,
      label: shortDayLabel(day),
      reviews: value?.reviews ?? 0,
      correct: value?.correct ?? 0,
      xp: value?.xp ?? 0,
      seconds: value?.seconds ?? 0,
    };
  });
  const rawByKey = new Map(RAW_CATALOG.map((med) => [med.clave, med]));
  const errors: ErrorRow[] = Object.entries(source.errors)
    .map(([clave, value]) => {
      const med = rawByKey.get(clave);
      return med ? {
        medicationId: RAW_CATALOG.findIndex((item) => item.clave === clave) + 1,
        clave,
        nombre: med.nombre,
        concentracion: med.concentracion,
        presentacion: med.presentacion,
        cantidad: med.cantidad,
        errors: value.count,
        lastError: value.lastAt,
      } : null;
    })
    .filter((row): row is ErrorRow => Boolean(row))
    .sort((a, b) => b.errors - a.errors || b.lastError.localeCompare(a.lastError))
    .slice(0, 12);
  const now = Date.now();
  const due = Object.values(source.cards).filter((card) => new Date(card.dueAt).getTime() <= now).length;
  const today = mexicoDay();
  const weekStart = startOfWeek(today);
  const weeklyResults = Object.keys(source.dailyResults).filter((day) => day >= weekStart).length;
  const level = levelInfo(source.lifetime.xp);
  const user: User = {
    id: "local",
    email: "",
    name: source.profile.name || "Estudiante",
    role: "user",
    xp: source.lifetime.xp,
    createdAt: source.createdAt,
    level,
  };
  return {
    user,
    level,
    metrics: {
      totalMeds: metrics.totalMeds,
      mastered: metrics.mastered,
      learning: metrics.learning,
      untracked: metrics.untracked,
      started: metrics.started,
      due,
      new: metrics.untracked,
      accuracy: metrics.accuracy,
      totalAttempts: metrics.totalAttempts,
      correctAttempts: metrics.correctAttempts,
      reviews: metrics.reviews,
      timeSeconds: metrics.seconds,
      streak: metrics.streak,
      longestStreak: metrics.longestStreak,
      activeDays: metrics.activeDays,
      dailyResults: metrics.dailyResults,
      bestTimeAttack: metrics.bestTimeAttack,
      xpWeek: metrics.xpWeek,
      xpTotal: metrics.xpTotal,
      reviewedToday: source.daily[today]?.reviews ?? 0,
    },
    weekly,
    errors,
    badges: getBadges(source.badges),
    ranks: { week: 1, all: 1 },
    weeklyChallenge: { target: 5, progress: weeklyResults, weekStart },
  };
}

export function bestsFromState(source = state): Record<string, { score: number; total: number }> {
  const result: Record<string, { score: number; total: number }> = {};
  for (const game of ["memorama", "parejas", "detecta", "misterioso", "supervivencia"]) {
    result[game] = { score: source.games[game]?.best ?? 0, total: game === "supervivencia" ? 30 : 6 };
  }
  return result;
}

export function setProfileName(name: string): void {
  mutate((draft) => {
    draft.profile.name = name.trim().slice(0, 80) || "Estudiante";
  });
}

export function setSoundEnabled(enabled: boolean): void {
  mutate((draft) => {
    draft.settings.sound = enabled;
  });
}

export function exportProgress(): string {
  return JSON.stringify(state, null, 2);
}

export function importProgress(text: string): void {
  const raw = JSON.parse(text) as unknown;
  if (!isObject(raw) || raw.version !== 1 || !isObject(raw.cards) || !isObject(raw.lifetime)) {
    throw new Error("El archivo no es un progreso válido de MEDIQUIZ.");
  }
  const next = sanitize(raw);
  persist(next);
}

export function clearProgress(): void {
  persist(emptyState());
}

export function resetForTests(): void {
  persist(emptyState());
}

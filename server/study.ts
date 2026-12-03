import { all, one, run } from "./db.js";
import { recordActivity } from "./activity.js";
import { evaluateBadges, type EarnedBadge } from "./achievements.js";
import { getMedication, getAllMedications, type MedicationDTO } from "./medications.js";
import { applyGrade, gradeXp, type CardState, type Grade } from "./srs.js";
import { mexicoDay, nowIso } from "./time.js";

export type CardMode = "clave" | "producto" | "experto_presentacion" | "experto_concentracion";
export type DeckMode = CardMode | "mixto" | "experto_mixto";
export type DeckSource = "smart" | "due" | "weak" | "nuevo" | "todos";

export interface DeckCard {
  mode: CardMode;
  med: MedicationDTO;
  reason: "repaso" | "nuevo" | "confuso" | "practica";
}

interface CardStateRow extends CardState {
  user_id: string;
  medication_id: number;
}

export async function getCardState(userId: string, medicationId: number): Promise<CardStateRow | undefined> {
  return one<CardStateRow>("SELECT * FROM card_states WHERE user_id = ? AND medication_id = ?", userId, medicationId);
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export async function buildDeck(
  userId: string,
  input: { mode: DeckMode; source: DeckSource; limit: number },
): Promise<{ cards: DeckCard[]; counts: { available: number; due: number; new: number; weak: number } }> {
  const limit = Math.min(40, Math.max(1, input.limit));
  const allMedsBase = await getAllMedications(userId);
  const allMeds =
    input.mode === "experto_concentracion"
      ? allMedsBase.filter((m) => m.concentracion && !m.concentracion.toLowerCase().startsWith("no aplica"))
      : input.mode === "experto_presentacion" || input.mode === "experto_mixto"
        ? allMedsBase.filter((m) => m.presentacion)
        : allMedsBase;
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

  let pool: MedicationDTO[];
  let reasonMap: Map<number, DeckCard["reason"]>;
  if (input.source === "due") {
    pool = shuffle(due);
    reasonMap = new Map(due.map((m) => [m.id, "repaso"]));
  } else if (input.source === "weak") {
    pool = weaknessSortedWeak(weak);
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
      const options: CardMode[] = canConcentration
        ? ["experto_presentacion", "experto_concentracion"]
        : ["experto_presentacion"];
      mode = options[Math.floor(Math.random() * options.length)];
    } else {
      mode = input.mode;
    }
    cards.push({ mode, med, reason: reasonMap.get(med.id) ?? "practica" });
  }
  // Variedad: evita tres cartas seguidas del mismo tipo en los modos mixtos.
  if (input.mode === "mixto" || input.mode === "experto_mixto") {
    const allowed = input.mode === "mixto" ? (["clave", "producto"] as CardMode[]) : (["experto_presentacion", "experto_concentracion"] as CardMode[]);
    for (let i = 0; i < cards.length; i++) {
      if (i >= 2 && cards[i].mode === cards[i - 1].mode && cards[i].mode === cards[i - 2].mode) {
        const replacement = allowed.find((m) => m !== cards[i].mode);
        if (replacement) cards[i].mode = replacement;
      }
    }
  }

  return {
    cards,
    counts: {
      available: allMeds.length,
      due: due.length,
      new: fresh.length,
      weak: weak.length,
    },
  };
}

function weaknessSortedWeak(weak: MedicationDTO[]): MedicationDTO[] {
  return shuffle(weak).sort((a, b) => b.progress.errors - a.progress.errors);
}

export async function scheduleCard(
  userId: string,
  medicationId: number,
  grade: Grade,
  now = new Date(),
): Promise<ReturnType<typeof applyGrade>> {
  const existing = await getCardState(userId, medicationId);
  const result = applyGrade(existing ?? null, grade, now);
  await run(
    `INSERT INTO card_states
       (user_id, medication_id, ease, interval_days, reps, lapses, due_at, last_grade, last_reviewed_at, first_seen_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, medication_id) DO UPDATE SET
       ease = excluded.ease,
       interval_days = excluded.interval_days,
       reps = excluded.reps,
       lapses = excluded.lapses,
       due_at = excluded.due_at,
       last_grade = excluded.last_grade,
       last_reviewed_at = excluded.last_reviewed_at`,
    userId,
    medicationId,
    result.ease,
    result.intervalDays,
    result.reps,
    result.lapses,
    result.dueAt,
    grade,
    now.toISOString(),
    existing?.first_seen_at ?? now.toISOString(),
  );
  return result;
}

export async function reviewCard(
  userId: string,
  medicationId: number,
  grade: Grade,
  mode: CardMode,
): Promise<{
  state: { dueAt: string; intervalDays: number; reps: number; lapses: number; ease: number };
  mastered: boolean;
  xp: number;
  nextDueAt: string;
  newBadges: EarnedBadge[];
}> {
  const med = await getMedication(userId, medicationId);
  if (!med) throw new Error("Medicamento no encontrado");
  const now = new Date();
  const result = await scheduleCard(userId, medicationId, grade, now);
  const xp = gradeXp(grade);
  await run(
    "INSERT INTO attempts (user_id, medication_id, mode, question_type, correct, response_ms, created_at, day) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    userId,
    medicationId,
    "flashcard",
    mode,
    grade === 3 ? 1 : 0,
    0,
    now.toISOString(),
    mexicoDay(now),
  );
  await recordActivity(userId, {
    day: mexicoDay(now),
    reviews: 1,
    total: 1,
    correct: grade === 3 ? 1 : 0,
    xp,
  });
  const newBadges = await evaluateBadges(userId);
  return {
    state: {
      dueAt: result.dueAt,
      intervalDays: result.intervalDays,
      reps: result.reps,
      lapses: result.lapses,
      ease: result.ease,
    },
    mastered: result.mastered,
    xp,
    nextDueAt: result.dueAt,
    newBadges,
  };
}

export async function dueCount(userId: string): Promise<number> {
  return (
    (await one<{ n: number }>(
      "SELECT COUNT(*) AS n FROM card_states WHERE user_id = ? AND due_at <= ?",
      userId,
      nowIso(),
    ))?.n ?? 0
  );
}

export async function cardStateCounts(userId: string): Promise<{ total: number; started: number; due: number }> {
  const total = (await one<{ n: number }>("SELECT COUNT(*) AS n FROM medications"))?.n ?? 0;
  const started =
    (await one<{ n: number }>("SELECT COUNT(*) AS n FROM card_states WHERE user_id = ?", userId))?.n ?? 0;
  return { total, started, due: await dueCount(userId) };
}

export async function getWeakMedicationIds(userId: string): Promise<number[]> {
  return (
    await all<{ medication_id: number }>(
      "SELECT medication_id FROM attempts WHERE user_id = ? AND correct = 0 GROUP BY medication_id ORDER BY COUNT(*) DESC",
      userId,
    )
  ).map((r) => r.medication_id);
}

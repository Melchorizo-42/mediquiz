export type Grade = 1 | 2 | 3;

export interface CardState {
  ease: number;
  interval_days: number;
  reps: number;
  lapses: number;
  due_at: string;
  last_grade: number | null;
  last_reviewed_at: string | null;
  first_seen_at: string;
}

export interface GradeResult {
  ease: number;
  intervalDays: number;
  reps: number;
  lapses: number;
  dueAt: string;
  mastered: boolean;
}

export const MASTERY_INTERVAL_DAYS = 7;
export const MASTERY_REPS = 3;

export function isMastered(state: Pick<CardState, "interval_days" | "reps">): boolean {
  return state.interval_days >= MASTERY_INTERVAL_DAYS && state.reps >= MASTERY_REPS;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Repetición espaciada inspirada en SM-2, simplificada para tres respuestas:
 * 1 = no lo recuerdo, 2 = lo estoy aprendiendo, 3 = lo recuerdo perfectamente.
 */
export function applyGrade(existing: CardState | null, grade: Grade, now = new Date()): GradeResult {
  const base: CardState = existing ?? {
    ease: 2.5,
    interval_days: 0,
    reps: 0,
    lapses: 0,
    due_at: now.toISOString(),
    last_grade: null,
    last_reviewed_at: null,
    first_seen_at: now.toISOString(),
  };

  let ease = base.ease || 2.5;
  let intervalDays = base.interval_days;
  let reps = base.reps;
  let lapses = base.lapses;
  let due: Date;

  if (grade === 1) {
    ease = Math.max(1.3, ease - 0.2);
    intervalDays = 0;
    reps = 0;
    lapses += 1;
    due = new Date(now.getTime() + 10 * 60_000);
  } else if (grade === 2) {
    ease = Math.max(1.3, ease - 0.05);
    intervalDays = base.reps === 0 ? 1 : Math.max(1, round1(base.interval_days * 1.2));
    reps += 1;
    due = new Date(now.getTime() + intervalDays * 86_400_000);
  } else {
    ease = Math.min(3, ease + 0.1);
    if (base.reps === 0) intervalDays = 1;
    else if (base.reps === 1) intervalDays = 3;
    else intervalDays = Math.min(365, Math.max(4, round1(base.interval_days * ease)));
    reps += 1;
    due = new Date(now.getTime() + intervalDays * 86_400_000);
  }

  return {
    ease: round1(ease),
    intervalDays,
    reps,
    lapses,
    dueAt: due.toISOString(),
    mastered: intervalDays >= MASTERY_INTERVAL_DAYS && reps >= MASTERY_REPS,
  };
}

export function gradeXp(grade: Grade): number {
  return grade === 3 ? 10 : grade === 2 ? 6 : 2;
}

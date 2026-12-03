import { all, one } from "./db.js";
import { mexicoDay, shiftDay, startOfWeek } from "./time.js";

export interface Metrics {
  totalMeds: number;
  started: number;
  mastered: number;
  learning: number;
  untracked: number;
  totalAttempts: number;
  correctAttempts: number;
  distinctMeds: number;
  accuracy: number;
  reviews: number;
  seconds: number;
  streak: number;
  longestStreak: number;
  activeDays: number;
  dailyResults: number;
  bestTimeAttack: number;
  perfectQuiz: boolean;
  xpWeek: number;
  xpTotal: number;
}

interface CountRow {
  n: number;
}

interface AttemptAgg {
  total: number;
  correct: number;
  distinct_meds: number;
}

interface StateAgg {
  started: number;
  mastered: number;
}

export async function getActivityDays(userId: string): Promise<string[]> {
  return (
    await all<{ day: string }>(
      "SELECT day FROM daily_activity WHERE user_id = ? AND (reviews > 0 OR seconds > 0) ORDER BY day",
      userId,
    )
  ).map((r) => r.day);
}

export function computeStreaks(days: string[]): { current: number; longest: number } {
  if (!days.length) return { current: 0, longest: 0 };
  const set = new Set(days);
  const today = mexicoDay();
  let cursor = today;
  if (!set.has(today)) cursor = shiftDay(today, -1);
  let current = 0;
  while (set.has(cursor)) {
    current++;
    cursor = shiftDay(cursor, -1);
  }
  let longest = 1;
  let run = 1;
  for (let i = 1; i < days.length; i++) {
    if (days[i] === shiftDay(days[i - 1], 1)) run++;
    else run = 1;
    if (run > longest) longest = run;
  }
  return { current, longest };
}

export async function getMetrics(userId: string): Promise<Metrics> {
  const totalMeds = (await one<CountRow>("SELECT COUNT(*) AS n FROM medications"))?.n ?? 0;
  const states =
    (await one<StateAgg>(
      `SELECT COUNT(*) AS started,
              COALESCE(SUM(CASE WHEN interval_days >= 7 AND reps >= 3 THEN 1 ELSE 0 END), 0) AS mastered
         FROM card_states WHERE user_id = ?`,
      userId,
    )) ?? { started: 0, mastered: 0 };
  const attempts =
    (await one<AttemptAgg>(
      `SELECT COUNT(*) AS total,
              COALESCE(SUM(correct), 0) AS correct,
              COUNT(DISTINCT medication_id) AS distinct_meds
         FROM attempts WHERE user_id = ?`,
      userId,
    )) ?? { total: 0, correct: 0, distinct_meds: 0 };
  const activity = (await one<{ seconds: number; reviews: number }>(
    "SELECT COALESCE(SUM(seconds), 0) AS seconds, COALESCE(SUM(reviews), 0) AS reviews FROM daily_activity WHERE user_id = ?",
    userId,
  )) ?? { seconds: 0, reviews: 0 };
  const days = await getActivityDays(userId);
  const streaks = computeStreaks(days);
  const dailyResults = (await one<CountRow>("SELECT COUNT(*) AS n FROM daily_results WHERE user_id = ?", userId))?.n ?? 0;
  const bestTimeAttack =
    (await one<{ best: number | null }>(
      "SELECT MAX(score) AS best FROM quiz_sessions WHERE user_id = ? AND mode = 'timeattack' AND completed_at IS NOT NULL",
      userId,
    ))?.best ?? 0;
  const perfectQuiz = Boolean(
    await one<CountRow>(
      "SELECT 1 AS n FROM quiz_sessions WHERE user_id = ? AND mode = 'quiz' AND completed_at IS NOT NULL AND total >= 10 AND score = total LIMIT 1",
      userId,
    ),
  );
  const weekStart = startOfWeek(mexicoDay());
  const xpWeek =
    (await one<CountRow>("SELECT COALESCE(SUM(xp), 0) AS n FROM daily_activity WHERE user_id = ? AND day >= ?", userId, weekStart))?.n ?? 0;
  const xpTotal = (await one<{ xp: number }>("SELECT xp FROM users WHERE id = ?", userId))?.xp ?? 0;

  return {
    totalMeds,
    started: states.started,
    mastered: states.mastered,
    learning: Math.max(0, states.started - states.mastered),
    untracked: Math.max(0, totalMeds - states.started),
    totalAttempts: attempts.total,
    correctAttempts: attempts.correct,
    distinctMeds: attempts.distinct_meds,
    accuracy: attempts.total ? Math.round((attempts.correct / attempts.total) * 100) : 0,
    reviews: attempts.total,
    seconds: activity.seconds,
    streak: streaks.current,
    longestStreak: streaks.longest,
    activeDays: days.length,
    dailyResults,
    bestTimeAttack,
    perfectQuiz,
    xpWeek,
    xpTotal,
  };
}

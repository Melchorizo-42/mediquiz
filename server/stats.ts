import { all, one } from "./db.js";
import { getBadges, type EarnedBadge } from "./achievements.js";
import { findUserById, toPublicUser, type PublicUser } from "./auth.js";
import { getMetrics } from "./metrics.js";
import { levelInfo, type LevelInfo } from "./session.js";
import { lastNDays, mexicoDay, shortDayLabel, startOfWeek } from "./time.js";

export interface WeeklyPoint {
  day: string;
  label: string;
  reviews: number;
  correct: number;
  xp: number;
  seconds: number;
}

export interface ErrorRow {
  medicationId: number;
  clave: string;
  nombre: string;
  concentracion: string;
  presentacion: string;
  cantidad: string;
  errors: number;
  lastError: string;
}

export interface StatsResponse {
  user: PublicUser;
  level: LevelInfo;
  metrics: {
    totalMeds: number;
    mastered: number;
    learning: number;
    untracked: number;
    started: number;
    due: number;
    new: number;
    accuracy: number;
    totalAttempts: number;
    correctAttempts: number;
    reviews: number;
    timeSeconds: number;
    streak: number;
    longestStreak: number;
    activeDays: number;
    dailyResults: number;
    bestTimeAttack: number;
    xpWeek: number;
    xpTotal: number;
    reviewedToday: number;
  };
  weekly: WeeklyPoint[];
  errors: ErrorRow[];
  badges: EarnedBadge[];
  ranks: { week: number; all: number };
  weeklyChallenge: { target: number; progress: number; weekStart: string };
}

export async function getRank(userId: string, range: "week" | "all"): Promise<number> {
  if (range === "all") {
    const mine = (await one<{ xp: number }>("SELECT xp FROM users WHERE id = ?", userId))?.xp ?? 0;
    return (await one<{ n: number }>("SELECT COUNT(*) + 1 AS n FROM users WHERE xp > ?", mine))?.n ?? 1;
  }
  const start = startOfWeek(mexicoDay());
  const row = await one<{ rank: number }>(
    `WITH scores AS (
       SELECT u.id, COALESCE(SUM(a.xp), 0) AS xp
         FROM users u
         LEFT JOIN daily_activity a ON a.user_id = u.id AND a.day >= ?
        GROUP BY u.id
     )
     SELECT (SELECT COUNT(*) + 1 FROM scores WHERE xp > (SELECT xp FROM scores WHERE id = ?)) AS rank`,
    start,
    userId,
  );
  return row?.rank ?? 1;
}

export async function buildStats(userId: string): Promise<StatsResponse> {
  const row = await findUserById(userId);
  if (!row) throw new Error("Usuario no encontrado");
  const user = toPublicUser(row);
  const m = await getMetrics(userId);
  const today = mexicoDay();
  const days = lastNDays(7, today);
  const activity = await all<{ day: string; reviews: number; correct: number; total: number; xp: number; seconds: number }>(
    `SELECT day, reviews, correct, total, xp, seconds FROM daily_activity
      WHERE user_id = ? AND day >= ? ORDER BY day`,
    userId,
    days[0],
  );
  const byDay = new Map(activity.map((a) => [a.day, a]));
  const weekly: WeeklyPoint[] = days.map((day) => {
    const a = byDay.get(day);
    return {
      day,
      label: shortDayLabel(day),
      reviews: a?.reviews ?? 0,
      correct: a?.correct ?? 0,
      xp: a?.xp ?? 0,
      seconds: a?.seconds ?? 0,
    };
  });
  const due = (await one<{ n: number }>(
    "SELECT COUNT(*) AS n FROM card_states WHERE user_id = ? AND due_at <= ?",
    userId,
    new Date().toISOString(),
  ))?.n ?? 0;
  const reviewedToday = (await one<{ reviews: number }>(
    "SELECT reviews FROM daily_activity WHERE user_id = ? AND day = ?",
    userId,
    today,
  ))?.reviews ?? 0;
  const errors = await all<ErrorRow>(
    `SELECT m.id AS medicationId, m.clave, m.nombre, m.concentracion, m.presentacion, m.cantidad,
            COUNT(*) AS errors, MAX(a.created_at) AS lastError
       FROM attempts a JOIN medications m ON m.id = a.medication_id
      WHERE a.user_id = ? AND a.correct = 0
      GROUP BY m.id
      ORDER BY errors DESC, lastError DESC
      LIMIT 12`,
    userId,
  );
  const weekStart = startOfWeek(today);
  const weeklyChallengeProgress =
    (await one<{ n: number }>("SELECT COUNT(*) AS n FROM daily_results WHERE user_id = ? AND day >= ?", userId, weekStart))?.n ?? 0;
  const badges = await getBadges(userId);
  const ranks = { week: await getRank(userId, "week"), all: await getRank(userId, "all") };

  return {
    user,
    level: levelInfo(user.xp),
    metrics: {
      totalMeds: m.totalMeds,
      mastered: m.mastered,
      learning: m.learning,
      untracked: m.untracked,
      started: m.started,
      due,
      new: m.untracked,
      accuracy: m.accuracy,
      totalAttempts: m.totalAttempts,
      correctAttempts: m.correctAttempts,
      reviews: m.reviews,
      timeSeconds: m.seconds,
      streak: m.streak,
      longestStreak: m.longestStreak,
      activeDays: m.activeDays,
      dailyResults: m.dailyResults,
      bestTimeAttack: m.bestTimeAttack,
      xpWeek: m.xpWeek,
      xpTotal: m.xpTotal,
      reviewedToday,
    },
    weekly,
    errors,
    badges,
    ranks,
    weeklyChallenge: { target: 5, progress: weeklyChallengeProgress, weekStart },
  };
}

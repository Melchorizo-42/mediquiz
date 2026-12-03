import { all, run } from "./db.js";
import { getMetrics, type Metrics } from "./metrics.js";
import { nowIso } from "./time.js";

export interface BadgeDefinition {
  id: string;
  title: string;
  description: string;
  icon: string;
  tone: "blue" | "green" | "amber" | "violet" | "rose";
  test: (m: Metrics) => boolean;
}

export const BADGES: BadgeDefinition[] = [
  {
    id: "first_review",
    title: "Primer paso",
    description: "Completa tu primer repaso.",
    icon: "footprints",
    tone: "blue",
    test: (m) => m.totalAttempts >= 1,
  },
  {
    id: "ten_discovered",
    title: "Explorador",
    description: "Estudia al menos 10 claves distintas.",
    icon: "compass",
    tone: "green",
    test: (m) => m.distinctMeds >= 10,
  },
  {
    id: "fifty_reviews",
    title: "Constancia",
    description: "Acumula 50 repasos.",
    icon: "repeat",
    tone: "blue",
    test: (m) => m.totalAttempts >= 50,
  },
  {
    id: "first_mastered",
    title: "Clave dominada",
    description: "Domina tu primera clave.",
    icon: "key",
    tone: "green",
    test: (m) => m.mastered >= 1,
  },
  {
    id: "five_mastered",
    title: "Cinco seguras",
    description: "Domina 5 claves.",
    icon: "shield",
    tone: "green",
    test: (m) => m.mastered >= 5,
  },
  {
    id: "twenty_mastered",
    title: "Memoria de acero",
    description: "Domina 20 claves.",
    icon: "brain",
    tone: "violet",
    test: (m) => m.mastered >= 20,
  },
  {
    id: "perfect_quiz",
    title: "Puntería perfecta",
    description: "Acierta las 10 preguntas de un quiz.",
    icon: "target",
    tone: "amber",
    test: (m) => m.perfectQuiz,
  },
  {
    id: "speed_15",
    title: "Ráfaga",
    description: "Acierta 15 claves en una ronda contrarreloj.",
    icon: "zap",
    tone: "amber",
    test: (m) => m.bestTimeAttack >= 15,
  },
  {
    id: "streak_3",
    title: "En marcha",
    description: "Estudia 3 días seguidos.",
    icon: "flame",
    tone: "amber",
    test: (m) => m.streak >= 3,
  },
  {
    id: "streak_7",
    title: "Semana firme",
    description: "Estudia 7 días seguidos.",
    icon: "calendar",
    tone: "rose",
    test: (m) => m.streak >= 7,
  },
  {
    id: "streak_30",
    title: "Hábito",
    description: "Estudia 30 días seguidos.",
    icon: "crown",
    tone: "violet",
    test: (m) => m.streak >= 30,
  },
  {
    id: "daily_5",
    title: "Ritual diario",
    description: "Completa 5 retos diarios.",
    icon: "sun",
    tone: "amber",
    test: (m) => m.dailyResults >= 5,
  },
  {
    id: "xp_1000",
    title: "Mil puntos",
    description: "Acumula 1,000 puntos de experiencia.",
    icon: "star",
    tone: "amber",
    test: (m) => m.xpTotal >= 1000,
  },
  {
    id: "accuracy_85",
    title: "Precisión",
    description: "Mantén 85% de aciertos con 50 respuestas o más.",
    icon: "check",
    tone: "green",
    test: (m) => m.totalAttempts >= 50 && m.accuracy >= 85,
  },
];

export interface EarnedBadge extends Omit<BadgeDefinition, "test"> {
  earnedAt: string | null;
}

export async function getBadges(userId: string): Promise<EarnedBadge[]> {
  const rows = await all<{ badge_id: string; earned_at: string }>(
    "SELECT badge_id, earned_at FROM user_badges WHERE user_id = ?",
    userId,
  );
  const map = new Map(rows.map((r) => [r.badge_id, r.earned_at]));
  return BADGES.map(({ test: _test, ...badge }) => ({ ...badge, earnedAt: map.get(badge.id) ?? null }));
}

export async function evaluateBadges(userId: string, metrics?: Metrics): Promise<EarnedBadge[]> {
  const m = metrics ?? (await getMetrics(userId));
  const earned = new Set(
    (await all<{ badge_id: string }>("SELECT badge_id FROM user_badges WHERE user_id = ?", userId)).map((r) => r.badge_id),
  );
  const awarded: EarnedBadge[] = [];
  const at = nowIso();
  for (const badge of BADGES) {
    if (earned.has(badge.id) || !badge.test(m)) continue;
    const result = await run(
      "INSERT INTO user_badges (user_id, badge_id, earned_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING",
      userId,
      badge.id,
      at,
    );
    if (result.changes > 0) {
      const { test: _test, ...rest } = badge;
      awarded.push({ ...rest, earnedAt: at });
    }
  }
  return awarded;
}

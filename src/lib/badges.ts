import type { Badge } from "./types";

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

export interface BadgeDefinition {
  id: string;
  title: string;
  description: string;
  icon: string;
  tone: Badge["tone"];
  test: (m: Metrics) => boolean;
}

export const BADGES: BadgeDefinition[] = [
  { id: "first_review", title: "Primer paso", description: "Completa tu primer repaso.", icon: "footprints", tone: "blue", test: (m) => m.totalAttempts >= 1 },
  { id: "ten_discovered", title: "Explorador", description: "Estudia al menos 10 claves distintas.", icon: "compass", tone: "green", test: (m) => m.distinctMeds >= 10 },
  { id: "fifty_reviews", title: "Constancia", description: "Acumula 50 repasos.", icon: "repeat", tone: "blue", test: (m) => m.totalAttempts >= 50 },
  { id: "first_mastered", title: "Clave dominada", description: "Domina tu primera clave.", icon: "key", tone: "green", test: (m) => m.mastered >= 1 },
  { id: "five_mastered", title: "Cinco seguras", description: "Domina 5 claves.", icon: "shield", tone: "green", test: (m) => m.mastered >= 5 },
  { id: "twenty_mastered", title: "Memoria de acero", description: "Domina 20 claves.", icon: "brain", tone: "violet", test: (m) => m.mastered >= 20 },
  { id: "perfect_quiz", title: "Puntería perfecta", description: "Acierta las 10 preguntas de un quiz.", icon: "target", tone: "amber", test: (m) => m.perfectQuiz },
  { id: "speed_15", title: "Ráfaga", description: "Acierta 15 claves en una ronda contrarreloj.", icon: "zap", tone: "amber", test: (m) => m.bestTimeAttack >= 15 },
  { id: "streak_3", title: "En marcha", description: "Estudia 3 días seguidos.", icon: "flame", tone: "amber", test: (m) => m.streak >= 3 },
  { id: "streak_7", title: "Semana firme", description: "Estudia 7 días seguidos.", icon: "calendar", tone: "rose", test: (m) => m.streak >= 7 },
  { id: "streak_30", title: "Hábito", description: "Estudia 30 días seguidos.", icon: "crown", tone: "violet", test: (m) => m.streak >= 30 },
  { id: "daily_5", title: "Ritual diario", description: "Completa 5 retos diarios.", icon: "sun", tone: "amber", test: (m) => m.dailyResults >= 5 },
  { id: "xp_1000", title: "Mil puntos", description: "Acumula 1,000 puntos de experiencia.", icon: "star", tone: "amber", test: (m) => m.xpTotal >= 1000 },
  { id: "accuracy_85", title: "Precisión", description: "Mantén 85% de aciertos con 50 respuestas o más.", icon: "check", tone: "green", test: (m) => m.totalAttempts >= 50 && m.accuracy >= 85 },
];

export interface EarnedBadge extends Omit<BadgeDefinition, "test"> {
  earnedAt: string | null;
}

export function getBadges(earned: Record<string, string>): EarnedBadge[] {
  return BADGES.map(({ test: _test, ...badge }) => ({ ...badge, earnedAt: earned[badge.id] ?? null }));
}

export function evaluateBadges(
  metrics: Metrics,
  earned: Record<string, string>,
): { badges: EarnedBadge[]; newlyEarned: EarnedBadge[] } {
  const next = { ...earned };
  const newlyEarned: EarnedBadge[] = [];
  const at = new Date().toISOString();
  for (const badge of BADGES) {
    if (next[badge.id] || !badge.test(metrics)) continue;
    next[badge.id] = at;
    const { test: _test, ...rest } = badge;
    newlyEarned.push({ ...rest, earnedAt: at });
  }
  return { badges: getBadges(next), newlyEarned };
}

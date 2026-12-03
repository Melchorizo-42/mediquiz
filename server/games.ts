import { randomUUID } from "node:crypto";
import { one, run } from "./db.js";
import { recordActivity } from "./activity.js";
import { evaluateBadges, type EarnedBadge } from "./achievements.js";
import { ApiError } from "./http.js";
import { getMedication } from "./medications.js";
import { scheduleCard } from "./study.js";
import { mexicoDay, nowIso } from "./time.js";

export type GameId = "memorama" | "parejas" | "detecta" | "misterioso" | "supervivencia";

export const GAME_IDS: GameId[] = ["memorama", "parejas", "detecta", "misterioso", "supervivencia"];

export function assertGame(value: string): asserts value is GameId {
  if (!GAME_IDS.includes(value as GameId)) throw new ApiError(400, "Juego no válido.", "INVALID_GAME");
}

export async function recordGameAttempt(
  userId: string,
  game: GameId,
  medicationId: number,
  correct: boolean,
  responseMs: number,
): Promise<{ xp: number; newBadges: EarnedBadge[]; medication: NonNullable<Awaited<ReturnType<typeof getMedication>>> }> {
  const medication = await getMedication(userId, medicationId);
  if (!medication) throw new ApiError(404, "Medicamento no encontrado.", "NOT_FOUND");
  const xp = correct ? 8 : 1;
  const now = new Date();
  await run(
    "INSERT INTO attempts (user_id, medication_id, mode, question_type, correct, response_ms, created_at, day) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    userId,
    medicationId,
    `juego:${game}`,
    game,
    correct ? 1 : 0,
    Math.max(0, Math.min(120_000, Math.round(responseMs))),
    now.toISOString(),
    mexicoDay(now),
  );
  await scheduleCard(userId, medicationId, correct ? 2 : 1, now);
  await recordActivity(userId, { reviews: 1, total: 1, correct: correct ? 1 : 0, xp });
  const newBadges = await evaluateBadges(userId);
  return { xp, newBadges, medication };
}

export async function completeGame(
  userId: string,
  game: GameId,
  score: number,
  total: number,
  seconds: number,
): Promise<{ bonus: number; best: number; newBadges: EarnedBadge[]; totalXp: number }> {
  const percent = total ? score / total : 0;
  const bonus = percent >= 0.8 ? 20 : 10;
  const now = nowIso();
  await run(
    "INSERT INTO game_results (id, user_id, game, score, total, seconds, xp, completed_at, day) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    randomUUID(),
    userId,
    game,
    score,
    total,
    Math.max(0, Math.min(1800, Math.round(seconds))),
    bonus,
    now,
    mexicoDay(now),
  );
  await recordActivity(userId, { seconds: Math.min(1800, Math.round(seconds)), xp: bonus, reviews: 0, total: 0, correct: 0 });
  const newBadges = await evaluateBadges(userId);
  const best = (await one<{ best: number | null }>(
    "SELECT MAX(score) AS best FROM game_results WHERE user_id = ? AND game = ?",
    userId,
    game,
  ))?.best ?? score;
  return { bonus, best, newBadges, totalXp: bonus };
}

export async function gameBests(userId: string): Promise<Record<string, { score: number; total: number }>> {
  const rows = await one<Record<string, unknown>>(
    `SELECT
       (SELECT MAX(score) FROM game_results WHERE user_id = ? AND game = 'memorama') AS memorama,
       (SELECT MAX(score) FROM game_results WHERE user_id = ? AND game = 'parejas') AS parejas,
       (SELECT MAX(score) FROM game_results WHERE user_id = ? AND game = 'detecta') AS detecta,
       (SELECT MAX(score) FROM game_results WHERE user_id = ? AND game = 'misterioso') AS misterioso,
       (SELECT MAX(score) FROM game_results WHERE user_id = ? AND game = 'supervivencia') AS supervivencia`,
    userId,
    userId,
    userId,
    userId,
    userId,
  );
  const result: Record<string, { score: number; total: number }> = {};
  for (const game of GAME_IDS) {
    result[game] = { score: Number(rows?.[game] ?? 0), total: game === "supervivencia" ? 30 : 6 };
  }
  return result;
}

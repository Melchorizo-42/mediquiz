import { api } from "./api";
import type { Badge } from "./types";

export type GameId = "memorama" | "parejas" | "detecta" | "misterioso" | "supervivencia";

export interface GameAttemptResult {
  xp: number;
  newBadges: Badge[];
  medication: unknown;
}

export interface GameCompleteResult {
  bonus: number;
  best: number;
  newBadges: Badge[];
  totalXp: number;
}

export function recordGameAttempt(game: GameId, medicationId: number, correct: boolean, responseMs = 0): Promise<GameAttemptResult> {
  return api.post<GameAttemptResult>("/api/games/attempt", { game, medicationId, correct, responseMs });
}

export function completeGame(game: GameId, score: number, total: number, seconds: number): Promise<GameCompleteResult> {
  return api.post<GameCompleteResult>("/api/games/complete", { game, score, total, seconds });
}

export function fetchGameBests(): Promise<{ bests: Record<string, { score: number; total: number }> }> {
  return api.get("/api/games/bests");
}

export function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function sample<T>(items: T[], count: number): T[] {
  return shuffle(items).slice(0, count);
}

export function productLabel(med: {
  nombre: string;
  concentracion: string;
  presentacion: string;
  cantidad: string;
}): string {
  const concentration = med.concentracion && !med.concentracion.toLowerCase().startsWith("no aplica") ? med.concentracion : "";
  return [med.nombre, concentration, [med.presentacion, med.cantidad].filter(Boolean).join(" · ")]
    .filter(Boolean)
    .join(" · ");
}

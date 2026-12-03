import { randomBytes } from "node:crypto";
import type { Response } from "express";
import { config, SESSION_COOKIE } from "./config.js";

export interface LevelInfo {
  number: number;
  name: string;
  xp: number;
  currentFloor: number;
  nextXp: number;
  progress: number;
}

const LEVEL_NAMES = ["Curioso", "Aprendiz", "Constante", "Experto", "Maestro", "Leyenda", "Guía"];

export function xpForLevel(level: number): number {
  return 50 * level * (level - 1);
}

export function levelInfo(xp: number): LevelInfo {
  let number = 1;
  while (number < 99 && xp >= xpForLevel(number + 1)) number++;
  const currentFloor = xpForLevel(number);
  const nextXp = xpForLevel(number + 1);
  const progress = nextXp > currentFloor ? Math.min(1, Math.max(0, (xp - currentFloor) / (nextXp - currentFloor))) : 1;
  return {
    number,
    name: LEVEL_NAMES[Math.min(LEVEL_NAMES.length - 1, number - 1)],
    xp,
    currentFloor,
    nextXp,
    progress,
  };
}

export function sessionCookie(token: string): string {
  const maxAge = config.sessionDays * 86_400;
  const parts = [
    `${SESSION_COOKIE}=${token}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAge}`,
  ];
  if (config.cookieSecure) parts.push("Secure");
  return parts.join("; ");
}

export function clearSessionCookie(res: Response): void {
  res.setHeader("Set-Cookie", `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

export function newSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

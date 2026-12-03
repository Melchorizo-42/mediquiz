import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { config, SESSION_COOKIE } from "./config.js";
import { one, run } from "./db.js";
import { levelInfo, newSessionToken, sessionCookie, clearSessionCookie, type LevelInfo } from "./session.js";
import { nowIso } from "./time.js";

export interface UserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  role: "admin" | "user";
  xp: number;
  created_at: string;
}

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  role: "admin" | "user";
  xp: number;
  createdAt: string;
  level: LevelInfo;
}

export interface AuthUser extends PublicUser {
  sessionId: string;
}

export function toPublicUser(user: UserRow): PublicUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    xp: user.xp,
    createdAt: user.created_at,
    level: levelInfo(user.xp),
  };
}

function scryptAsync(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (error, derived) => {
      if (error) reject(error);
      else resolve(derived as Buffer);
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const derived = await scryptAsync(password, salt);
  return `scrypt$16384$8$1$${salt}$${derived.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [, n, r, p, salt, hash] = parts;
  const expected = Buffer.from(hash, "hex");
  const derived = await new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, expected.length, { N: Number(n), r: Number(r), p: Number(p) }, (error, value) => {
      if (error) reject(error);
      else resolve(value as Buffer);
    });
  });
  return expected.length === derived.length && timingSafeEqual(expected, derived);
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export async function createSession(userId: string): Promise<string> {
  const token = newSessionToken();
  const now = new Date();
  const expires = new Date(now.getTime() + config.sessionDays * 86_400_000);
  await run(
    "INSERT INTO sessions (id, user_id, token_hash, created_at, expires_at) VALUES (?, ?, ?, ?, ?)",
    randomUUID(),
    userId,
    sha256(token),
    now.toISOString(),
    expires.toISOString(),
  );
  await run("DELETE FROM sessions WHERE expires_at < ?", now.toISOString());
  return token;
}

export async function revokeSession(sessionId: string): Promise<void> {
  await run("DELETE FROM sessions WHERE id = ?", sessionId);
}

function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return undefined;
}

interface SessionRow extends UserRow {
  session_id: string;
  expires_at: string;
}

export function attachUser(req: Request, _res: Response, next: NextFunction): void {
  void (async () => {
    const token = readCookie(req.headers.cookie, SESSION_COOKIE);
    if (!token) {
      next();
      return;
    }
    const row = await one<SessionRow>(
      `SELECT u.*, s.id AS session_id, s.expires_at
         FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ?`,
      sha256(token),
    );
    if (!row || new Date(row.expires_at).getTime() < Date.now()) {
      next();
      return;
    }
    req.user = { ...toPublicUser(row), sessionId: row.session_id };
    next();
  })().catch(next);
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: "Inicia sesión para continuar.", code: "NO_AUTH" });
    return;
  }
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: "Inicia sesión para continuar.", code: "NO_AUTH" });
    return;
  }
  if (req.user.role !== "admin") {
    res.status(403).json({ error: "No tienes permisos de administración.", code: "FORBIDDEN" });
    return;
  }
  next();
}

export function sendSession(res: Response, token: string): void {
  res.setHeader("Set-Cookie", sessionCookie(token));
}

export function endSession(res: Response): void {
  clearSessionCookie(res);
}

export async function addXp(userId: string, xp: number): Promise<void> {
  if (xp <= 0) return;
  await run("UPDATE users SET xp = xp + ? WHERE id = ?", xp, userId);
}

export async function findUserByEmail(email: string): Promise<UserRow | undefined> {
  return one<UserRow>("SELECT * FROM users WHERE email = ?", email.toLowerCase());
}

export async function findUserById(id: string): Promise<UserRow | undefined> {
  return one<UserRow>("SELECT * FROM users WHERE id = ?", id);
}

export async function createUser(input: {
  email: string;
  name: string;
  passwordHash: string;
  role?: "admin" | "user";
}): Promise<UserRow> {
  const id = randomUUID();
  const createdAt = nowIso();
  await run(
    "INSERT INTO users (id, email, name, password_hash, role, xp, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)",
    id,
    input.email.toLowerCase(),
    input.name,
    input.passwordHash,
    input.role ?? "user",
    createdAt,
  );
  return (await findUserById(id))!;
}

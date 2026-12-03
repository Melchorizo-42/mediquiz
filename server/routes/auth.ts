import { Router } from "express";
import { z } from "zod";
import { one, run, transaction } from "../db.js";
import {
  createSession,
  createUser,
  endSession,
  findUserByEmail,
  findUserById,
  hashPassword,
  requireAuth,
  revokeSession,
  sendSession,
  toPublicUser,
  verifyPassword,
  type UserRow,
} from "../auth.js";
import { ApiError, asyncRoute, parseBody, rateLimit } from "../http.js";

export const authRouter = Router();

const emailSchema = z.string().trim().toLowerCase().email("Escribe un correo válido.").max(160);
const passwordSchema = z.string().min(8, "La contraseña debe tener al menos 8 caracteres.").max(200);
const nameSchema = z.string().trim().min(2, "Escribe tu nombre.").max(80);

const loginSchema = z.object({ email: emailSchema, password: z.string().min(1).max(200) });
const registerSchema = z.object({
  code: z.string().trim().min(4).max(40),
  name: nameSchema,
  email: emailSchema,
  password: passwordSchema,
});
const profileSchema = z.object({
  name: nameSchema.optional(),
  currentPassword: z.string().max(200).optional(),
  newPassword: passwordSchema.optional(),
});

interface InviteRow {
  code: string;
  note: string;
  max_uses: number;
  uses: number;
  expires_at: string | null;
  revoked: number;
}

async function validInvite(code: string): Promise<InviteRow | undefined> {
  return one<InviteRow>("SELECT * FROM invites WHERE code = ?", code.trim().toUpperCase());
}

function inviteProblem(invite: InviteRow | undefined): string | null {
  if (!invite) return "La invitación no existe.";
  if (invite.revoked) return "Esta invitación fue revocada.";
  if (invite.expires_at && new Date(invite.expires_at).getTime() < Date.now()) return "Esta invitación expiró.";
  if (invite.uses >= invite.max_uses) return "Esta invitación ya alcanzó su límite de usos.";
  return null;
}

authRouter.get(
  "/invite/:code",
  rateLimit("invite-check", 60, 15 * 60_000),
  asyncRoute(async (req, res) => {
    const invite = await validInvite(String(req.params.code ?? ""));
    const problem = inviteProblem(invite);
    res.json({
      valid: !problem,
      problem,
      note: problem ? "" : invite?.note ?? "",
      remaining: invite ? Math.max(0, invite.max_uses - invite.uses) : 0,
    });
  }),
);

authRouter.post(
  "/login",
  rateLimit("login", 40, 15 * 60_000),
  asyncRoute(async (req, res) => {
    const { email, password } = parseBody(loginSchema, req);
    const user = await findUserByEmail(email);
    if (!user || !(await verifyPassword(password, user.password_hash))) {
      throw new ApiError(401, "Correo o contraseña incorrectos.", "BAD_CREDENTIALS");
    }
    const token = await createSession(user.id);
    sendSession(res, token);
    res.json({ user: toPublicUser(user) });
  }),
);

authRouter.post(
  "/register",
  rateLimit("register", 20, 60 * 60_000),
  asyncRoute(async (req, res) => {
    const { code, name, email, password } = parseBody(registerSchema, req);
    const invite = await validInvite(code);
    const problem = inviteProblem(invite);
    if (problem) throw new ApiError(400, problem, "INVITE_INVALID");
    if (await findUserByEmail(email)) throw new ApiError(409, "Ese correo ya tiene una cuenta.", "EMAIL_TAKEN");
    const passwordHash = await hashPassword(password);
    let user: UserRow;
    try {
      user = await transaction(async () => {
        const freshInvite = await validInvite(code);
        const freshProblem = inviteProblem(freshInvite);
        if (freshProblem) throw new ApiError(400, freshProblem, "INVITE_INVALID");
        const created = await createUser({ email, name, passwordHash, role: "user" });
        await run("UPDATE invites SET uses = uses + 1 WHERE code = ?", freshInvite!.code);
        return created;
      });
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(409, "No se pudo crear la cuenta. Intenta de nuevo.", "REGISTER_FAILED");
    }
    const token = await createSession(user.id);
    sendSession(res, token);
    res.status(201).json({ user: toPublicUser(user) });
  }),
);

authRouter.get("/me", requireAuth, asyncRoute(async (req, res) => {
  const user = await findUserById(req.user!.id);
  if (!user) {
    res.status(401).json({ error: "Sesión no válida.", code: "NO_AUTH" });
    return;
  }
  res.json({ user: toPublicUser(user) });
}));

authRouter.post("/logout", requireAuth, asyncRoute(async (req, res) => {
  await revokeSession(req.user!.sessionId);
  endSession(res);
  res.json({ ok: true });
}));

authRouter.patch(
  "/profile",
  rateLimit("profile", 30, 15 * 60_000),
  asyncRoute(async (req, res) => {
    if (!req.user) throw new ApiError(401, "Inicia sesión para continuar.", "NO_AUTH");
    const body = parseBody(profileSchema, req);
    if (!body.name && !body.newPassword) throw new ApiError(400, "No hay cambios para guardar.", "EMPTY");
    const user = await findUserById(req.user.id);
    if (!user) throw new ApiError(404, "Usuario no encontrado.", "NOT_FOUND");
    if (body.newPassword) {
      if (!body.currentPassword) throw new ApiError(400, "Escribe tu contraseña actual.", "PASSWORD_REQUIRED");
      const valid = await verifyPassword(body.currentPassword, user.password_hash);
      if (!valid) throw new ApiError(400, "La contraseña actual no es correcta.", "BAD_PASSWORD");
      const hash = await hashPassword(body.newPassword);
      await run("UPDATE users SET password_hash = ? WHERE id = ?", hash, user.id);
    }
    if (body.name) await run("UPDATE users SET name = ? WHERE id = ?", body.name, user.id);
    const updated = (await findUserById(user.id))!;
    res.json({ user: toPublicUser(updated) });
  }),
);

import { Router } from "express";
import { z } from "zod";
import { all, one } from "../db.js";
import { asyncRoute } from "../http.js";
import { levelInfo } from "../session.js";
import { mexicoDay, startOfWeek } from "../time.js";

export const communityRouter = Router();

interface AggRow {
  id: string;
  name: string;
  role: "admin" | "user";
  xp: number;
  weekXp: number;
}

const rangeSchema = z.object({ range: z.enum(["week", "all"]).optional().default("week") });

communityRouter.get("/community", asyncRoute(async (req, res) => {
  const parsed = rangeSchema.safeParse(req.query);
  const range = parsed.success ? parsed.data.range : "week";
  const weekStart = startOfWeek(mexicoDay());
  const users = await all<AggRow>(
    `SELECT u.id, u.name, u.role, u.xp,
            COALESCE(SUM(CASE WHEN a.day >= ? THEN a.xp ELSE 0 END), 0) AS weekXp
       FROM users u
       LEFT JOIN daily_activity a ON a.user_id = u.id
      GROUP BY u.id`,
    weekStart,
  );
  const masteredRows = await all<{ user_id: string; mastered: number }>(
    `SELECT user_id, COUNT(*) AS mastered FROM card_states
      WHERE interval_days >= 7 AND reps >= 3 GROUP BY user_id`,
  );
  const mastered = new Map(masteredRows.map((r) => [r.user_id, r.mastered]));
  const sorted = [...users].sort((a, b) =>
    range === "week" ? b.weekXp - a.weekXp || b.xp - a.xp : b.xp - a.xp,
  );
  const ranked = sorted.map((user, index) => ({
    rank: index + 1,
    id: user.id,
    name: user.name,
    role: user.role,
    xp: user.xp,
    weekXp: user.weekXp,
    mastered: mastered.get(user.id) ?? 0,
    level: levelInfo(user.xp),
    isMe: user.id === req.user!.id,
  }));
  const me = ranked.find((r) => r.isMe);
  const challengeProgress =
    (await one<{ n: number }>(
      "SELECT COUNT(*) AS n FROM daily_results WHERE user_id = ? AND day >= ?",
      req.user!.id,
      weekStart,
    ))?.n ?? 0;
  res.json({
    range,
    weekStart,
    leaderboard: ranked.slice(0, 20),
    me,
    totalParticipants: ranked.length,
    weeklyChallenge: { target: 5, progress: challengeProgress },
  });
}));

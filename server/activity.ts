import { run } from "./db.js";
import { addXp } from "./auth.js";
import { mexicoDay } from "./time.js";

export interface ActivityDelta {
  seconds?: number;
  reviews?: number;
  correct?: number;
  total?: number;
  xp?: number;
  day?: string;
}

export async function recordActivity(userId: string, delta: ActivityDelta): Promise<void> {
  const day = delta.day ?? mexicoDay();
  const seconds = Math.max(0, Math.min(3600, Math.round(delta.seconds ?? 0)));
  const reviews = Math.max(0, Math.round(delta.reviews ?? 0));
  const correct = Math.max(0, Math.round(delta.correct ?? 0));
  const total = Math.max(0, Math.round(delta.total ?? 0));
  const xp = Math.max(0, Math.round(delta.xp ?? 0));
  await run(
    `INSERT INTO daily_activity (user_id, day, seconds, reviews, correct, total, xp)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, day) DO UPDATE SET
       seconds = daily_activity.seconds + excluded.seconds,
       reviews = daily_activity.reviews + excluded.reviews,
       correct = daily_activity.correct + excluded.correct,
       total = daily_activity.total + excluded.total,
       xp = daily_activity.xp + excluded.xp`,
    userId,
    day,
    seconds,
    reviews,
    correct,
    total,
    xp,
  );
  if (xp > 0) await addXp(userId, xp);
}

import { config } from "./config.js";

const dayFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: config.timeZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function nowIso(): string {
  return new Date().toISOString();
}

/** Día calendario en la zona de México (YYYY-MM-DD). */
export function mexicoDay(date: Date | string = new Date()): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return dayFormatter.format(d);
}

export function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60_000);
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

export function isoInDays(days: number, from = new Date()): string {
  return addDays(from, days).toISOString();
}

export function isoInMinutes(minutes: number, from = new Date()): string {
  return addMinutes(from, minutes).toISOString();
}

export function dayToUtc(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function shiftDay(day: string, delta: number): string {
  const d = dayToUtc(day);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

export function startOfWeek(day: string): string {
  const d = dayToUtc(day);
  const dow = d.getUTCDay(); // 0 domingo
  const delta = dow === 0 ? -6 : 1 - dow;
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

export function lastNDays(n: number, endDay = mexicoDay()): string[] {
  const days: string[] = [];
  for (let i = n - 1; i >= 0; i--) days.push(shiftDay(endDay, -i));
  return days;
}

const shortFormatter = new Intl.DateTimeFormat("es-MX", { weekday: "short", timeZone: "UTC" });
const longFormatter = new Intl.DateTimeFormat("es-MX", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

export function shortDayLabel(day: string): string {
  return shortFormatter.format(dayToUtc(day)).replace(".", "").slice(0, 3);
}

export function longDayLabel(day: string): string {
  return longFormatter.format(dayToUtc(day));
}

export function humanDate(dateIso: string): string {
  return new Intl.DateTimeFormat("es-MX", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: config.timeZone,
  }).format(new Date(dateIso));
}

/** Da formato a segundos como "2 h 15 min". */
export function humanDuration(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

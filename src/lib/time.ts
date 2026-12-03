const dayFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Mexico_City",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const shortFormatter = new Intl.DateTimeFormat("es-MX", { weekday: "short", timeZone: "UTC" });

export function nowIso(): string {
  return new Date().toISOString();
}

export function mexicoDay(date: Date | string = new Date()): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return dayFormatter.format(d);
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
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
  const dow = d.getUTCDay();
  const delta = dow === 0 ? -6 : 1 - dow;
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

export function lastNDays(n: number, endDay = mexicoDay()): string[] {
  const days: string[] = [];
  for (let i = n - 1; i >= 0; i--) days.push(shiftDay(endDay, -i));
  return days;
}

export function shortDayLabel(day: string): string {
  return shortFormatter.format(dayToUtc(day)).replace(".", "").slice(0, 3);
}


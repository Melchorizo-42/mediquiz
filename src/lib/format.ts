export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function firstName(name: string): string {
  return name.split(/\s+/)[0] ?? name;
}

export function plural(count: number, singular: string, pluralForm: string): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

export function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Buenos días";
  if (hour < 19) return "Buenas tardes";
  return "Buenas noches";
}

export function todayLong(): string {
  const text = new Intl.DateTimeFormat("es-MX", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", year: "numeric" }).format(new Date(value));
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("es-MX", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function humanDuration(seconds: number): string {
  if (!seconds) return "0 min";
  if (seconds < 60) return "< 1 min";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

export function dueLabel(iso: string | null): string {
  if (!iso) return "Sin programar";
  const diff = new Date(iso).getTime() - Date.now();
  if (diff <= 0) return "Pendiente ahora";
  const hours = diff / 3_600_000;
  if (hours < 1) return `En ${Math.max(1, Math.round(hours * 60))} min`;
  if (hours < 24) return `En ${Math.round(hours)} h`;
  return `En ${Math.round(hours / 24)} días`;
}

export function percent(value: number, total: number): number {
  if (!total) return 0;
  return Math.round((value / total) * 100);
}

export function fichaLine(med: {
  clave: string;
  nombre: string;
  concentracion: string;
  presentacion: string;
  cantidad: string;
}): string {
  return [med.clave, med.nombre, med.concentracion, [med.presentacion, med.cantidad].filter(Boolean).join(" ")]
    .filter(Boolean)
    .join(" · ");
}

export function todayCountdown(nextDay: string): string {
  const now = new Date();
  const target = new Date(`${nextDay}T06:00:00Z`);
  const diff = Math.max(0, target.getTime() - now.getTime());
  const hours = Math.floor(diff / 3_600_000);
  const minutes = Math.floor((diff % 3_600_000) / 60_000);
  return hours > 0 ? `${hours} h ${minutes} min` : `${minutes} min`;
}

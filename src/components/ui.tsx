import {
  Award,
  Brain,
  CalendarDays,
  Check,
  Compass,
  Crown,
  Flame,
  Footprints,
  KeyRound,
  Loader2,
  RefreshCw,
  Repeat2,
  ShieldCheck,
  Star,
  Sun,
  Target,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { initials } from "../lib/format";
import type { Badge } from "../lib/types";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "success" | "soft" | "hero-ghost";
type ButtonSize = "sm" | "md" | "lg";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: ReactNode;
  full?: boolean;
}

export function Button({
  variant = "primary",
  size = "md",
  loading,
  icon,
  full,
  className = "",
  children,
  disabled,
  ...rest
}: ButtonProps) {
  return (
    <button
      type="button"
      className={`btn btn-${variant} btn-${size} ${full ? "btn-full" : ""} ${className}`}
      disabled={disabled || loading}
      {...rest}
    >
      {loading ? <Loader2 size={17} className="spin" /> : icon}
      <span>{children}</span>
    </button>
  );
}

export function Card({
  children,
  className = "",
  as: Tag = "div",
  id,
}: {
  children: ReactNode;
  className?: string;
  as?: "div" | "section" | "article";
  id?: string;
}) {
  return <Tag id={id} className={`card ${className}`}>{children}</Tag>;
}

export function LevelPill({ level, compact = false }: { level: { number: number; name: string }; compact?: boolean }) {
  return (
    <span className="level-pill" title={`Nivel ${level.number} · ${level.name}`}>
      <Star size={13} fill="currentColor" />
      {compact ? `Nv. ${level.number}` : `Nivel ${level.number} · ${level.name}`}
    </span>
  );
}

export function KeyBadge({ children, size = "md" }: { children: ReactNode; size?: "sm" | "md" | "lg" }) {
  return <span className={`key-badge key-${size}`}>{children}</span>;
}

export function Pill({ children, tone = "neutral", dot = false }: { children: ReactNode; tone?: string; dot?: boolean }) {
  return (
    <span className={`pill pill-${tone}`}>
      {dot ? <span className="pill-dot" /> : null}
      {children}
    </span>
  );
}

export function ProgressBar({ value, tone = "blue", height = 8, showLabel = false }: { value: number; tone?: string; height?: number; showLabel?: boolean }) {
  const safe = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className={`progress progress-${tone}`} style={{ height }} role="progressbar" aria-valuenow={safe} aria-valuemin={0} aria-valuemax={100}>
      <span className="progress-fill" style={{ width: `${safe}%` }} />
      {showLabel ? <span className="progress-label">{safe}%</span> : null}
    </div>
  );
}

export function Ring({
  value,
  size = 132,
  stroke = 10,
  label,
  sublabel,
  tone = "green",
}: {
  value: number;
  size?: number;
  stroke?: number;
  label: ReactNode;
  sublabel?: string;
  tone?: string;
}) {
  const id = `ring-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const safe = Math.max(0, Math.min(100, value));
  const offset = circumference - (safe / 100) * circumference;
  return (
    <div className={`ring ring-${tone}`} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${safe}%`}>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="currentColor" />
            <stop offset="100%" stopColor="var(--green-400)" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--ring-track, rgba(11, 27, 51, 0.09))" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={`url(#${id})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: "stroke-dashoffset .8s cubic-bezier(.2,.7,.2,1)" }}
        />
      </svg>
      <div className="ring-copy">
        <strong>{label}</strong>
        {sublabel ? <span>{sublabel}</span> : null}
      </div>
    </div>
  );
}

export function Avatar({ name, size = 40, tone = 0 }: { name: string; size?: number; tone?: number }) {
  return (
    <span className={`avatar avatar-tone-${tone % 5}`} style={{ width: size, height: size, fontSize: Math.max(12, size * 0.34) }} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

export function StatCard({
  icon,
  label,
  value,
  hint,
  tone = "blue",
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  hint?: string;
  tone?: string;
}) {
  return (
    <div className="stat-card">
      <span className={`stat-icon tone-${tone}`}>{icon}</span>
      <div className="stat-copy">
        <span className="stat-label">{label}</span>
        <strong className="stat-value">{value}</strong>
        {hint ? <span className="stat-hint">{hint}</span> : null}
      </div>
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  eyebrow,
  actions,
}: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="page-head">
      <div>
        {eyebrow ? <span className="eyebrow">{eyebrow}</span> : null}
        <h1>{title}</h1>
        {subtitle ? <p>{subtitle}</p> : null}
      </div>
      {actions ? <div className="page-actions">{actions}</div> : null}
    </header>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  wide = false,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className={`modal ${wide ? "modal-wide" : ""}`} role="dialog" aria-modal="true" tabIndex={-1} ref={ref}>
        <div className="modal-head">
          <div>{typeof title === "string" ? <h2>{title}</h2> : title}</div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar">
            <X size={19} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer ? <div className="modal-foot">{footer}</div> : null}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirmar",
  cancelLabel = "Cancelar",
  danger = false,
  loading = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      footer={
        <>
          <Button variant="ghost" onClick={onCancel} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button variant={danger ? "danger" : "primary"} onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="confirm-copy">{message}</p>
    </Modal>
  );
}

export function EmptyState({ icon, title, message, action }: { icon: ReactNode; title: string; message?: string; action?: ReactNode }) {
  return (
    <div className="empty-state">
      <span className="empty-icon">{icon}</span>
      <h3>{title}</h3>
      {message ? <p>{message}</p> : null}
      {action ? <div className="empty-action">{action}</div> : null}
    </div>
  );
}

export function Skeleton({ className = "", height = 18 }: { className?: string; height?: number }) {
  return <span className={`skeleton ${className}`} style={{ height }} />;
}

export function PageSkeleton() {
  return (
    <div className="page-skeleton">
      <Skeleton height={36} className="w-40" />
      <Skeleton height={16} className="w-60" />
      <div className="grid-3">
        <Skeleton height={120} />
        <Skeleton height={120} />
        <Skeleton height={120} />
      </div>
      <Skeleton height={280} />
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Card className="error-state">
      <span className="stat-icon tone-rose">
        <RefreshCw size={20} />
      </span>
      <div>
        <h3>No pudimos cargar esta sección</h3>
        <p>{message}</p>
        {onRetry ? (
          <Button variant="secondary" size="sm" onClick={onRetry} icon={<RefreshCw size={15} />}>
            Reintentar
          </Button>
        ) : null}
      </div>
    </Card>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: T;
  options: Array<{ value: T; label: string; icon?: ReactNode }>;
  onChange: (value: T) => void;
  ariaLabel: string;
}) {
  return (
    <div className="segmented" role="group" aria-label={ariaLabel}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={value === option.value ? "is-active" : ""}
          onClick={() => onChange(option.value)}
          aria-pressed={value === option.value}
        >
          {option.icon}
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function SectionTitle({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="section-title">
      <div>
        <h2>{title}</h2>
        {subtitle ? <p>{subtitle}</p> : null}
      </div>
      {action}
    </div>
  );
}

const BADGE_ICONS: Record<string, LucideIcon> = {
  footprints: Footprints,
  compass: Compass,
  repeat: Repeat2,
  key: KeyRound,
  shield: ShieldCheck,
  brain: Brain,
  target: Target,
  zap: Zap,
  flame: Flame,
  calendar: CalendarDays,
  crown: Crown,
  sun: Sun,
  star: Star,
  check: Check,
  award: Award,
};

export function BadgeMedallion({ badge, earned = true, size = 58 }: { badge: Badge; earned?: boolean; size?: number }) {
  const Icon = BADGE_ICONS[badge.icon] ?? Award;
  return (
    <span
      className={`badge-medallion tone-${badge.tone} ${earned ? "" : "is-locked"}`}
      style={{ width: size, height: size }}
      title={badge.description}
    >
      <Icon size={size * 0.42} />
    </span>
  );
}

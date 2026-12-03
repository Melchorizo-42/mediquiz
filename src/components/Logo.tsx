import { useId } from "react";
import { Link } from "react-router-dom";

export function LogoMark({ size = 44 }: { size?: number }) {
  const gradientId = `mq-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true" className="logo-mark">
      <defs>
        <linearGradient id={gradientId} x1="4" y1="2" x2="44" y2="46" gradientUnits="userSpaceOnUse">
          <stop stopColor="#2D8CFF" />
          <stop offset="0.55" stopColor="#1768E5" />
          <stop offset="1" stopColor="#10B981" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="46" height="46" rx="14" fill={`url(#${gradientId})`} />
      <rect x="1" y="1" width="46" height="46" rx="14" stroke="rgba(255,255,255,.25)" />
      <path d="M24 12.5V35.5M12.5 24H35.5" stroke="white" strokeWidth="6.4" strokeLinecap="round" />
      <circle cx="37.5" cy="10.5" r="5.6" fill="#A7F3D0" stroke="#0B1F3A" strokeWidth="2" />
      <path d="m35.2 10.6 1.6 1.6 3-3.2" stroke="#0B1F3A" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ compact = false, light = false }: { compact?: boolean; light?: boolean }) {
  return (
    <Link to="/" className={`logo ${light ? "logo-light" : ""}`} aria-label="MEDIQUIZ, ir al inicio">
      <LogoMark size={compact ? 36 : 42} />
      <span className="logo-type">
        <span className="logo-name">medi<span>quiz</span></span>
        {!compact ? <span className="logo-tag">Aprende. Practica. Memoriza. Domina.</span> : null}
      </span>
    </Link>
  );
}

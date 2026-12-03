import { useEffect } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import {
  BarChart3,
  BookOpen,
  ChevronRight,
  Gamepad2,
  Home,
  Layers,
  LogOut,
  Menu,
  MoreHorizontal,
  Settings,
  ShieldCheck,
  Sparkles,
  Trophy,
  UserRound,
  Volume2,
  VolumeX,
  Zap,
  FlaskConical,
} from "lucide-react";
import { useAuth } from "../lib/AuthContext";
import { useSound } from "../lib/SoundContext";
import { Avatar, LevelPill } from "./ui";
import { Logo } from "./Logo";

const primaryNav = [
  { to: "/", label: "Inicio", icon: Home, end: true },
  { to: "/estudiar", label: "Flashcards", icon: Layers },
  { to: "/quiz", label: "Quiz", icon: Zap },
  { to: "/experto", label: "Modo experto", icon: FlaskConical },
  { to: "/catalogo", label: "Catálogo", icon: BookOpen },
  { to: "/juegos", label: "Juegos", icon: Gamepad2 },
];

const progressNav = [
  { to: "/estadisticas", label: "Estadísticas", icon: BarChart3 },
  { to: "/comunidad", label: "Comunidad", icon: Trophy },
];

function NavItem({
  to,
  label,
  icon: Icon,
  end,
  onClick,
}: {
  to: string;
  label: string;
  icon: typeof Home;
  end?: boolean;
  onClick?: () => void;
}) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) => `nav-item ${isActive ? "is-active" : ""}`}
      onClick={onClick}
    >
      <Icon size={19} strokeWidth={1.9} />
      <span>{label}</span>
      <ChevronRight size={15} className="nav-chevron" />
    </NavLink>
  );
}

export function AppLayout() {
  const { user, logout } = useAuth();
  const { enabled, toggle } = useSound();
  const location = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [location.pathname]);

  if (!user) return null;
  const moreActive = ["/juegos", "/experto", "/estadisticas", "/comunidad", "/perfil", "/admin"].some((path) =>
    location.pathname.startsWith(path),
  );

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-head">
          <Logo />
        </div>
        <div className="sidebar-scroll">
          <nav className="sidebar-nav" aria-label="Navegación principal">
            <span className="nav-label">Aprender</span>
            {primaryNav.map((item) => (
              <NavItem key={item.to} {...item} />
            ))}
            <span className="nav-label nav-label-spaced">Progreso</span>
            {progressNav.map((item) => (
              <NavItem key={item.to} {...item} />
            ))}
            {user.role === "admin" ? (
              <NavItem to="/admin" label="Administración" icon={Settings} />
            ) : null}
          </nav>

          <Link to="/quiz?mode=daily" className="sidebar-daily">
            <span className="sidebar-daily-icon">
              <Sparkles size={18} />
            </span>
            <span>
              <strong>Reto diario</strong>
              <small>5 preguntas · una vez al día</small>
            </span>
            <ChevronRight size={15} />
          </Link>
        </div>

        <div className="sidebar-foot">
          <button type="button" className="sound-toggle" onClick={toggle} aria-label={enabled ? "Silenciar sonidos" : "Activar sonidos"}>
            {enabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
            <span>{enabled ? "Sonido activo" : "Sonido apagado"}</span>
          </button>
          <div className="sidebar-user">
            <Link to="/perfil" className="sidebar-user-link">
              <Avatar name={user.name} size={38} />
              <span>
                <strong>{user.name}</strong>
                <small>
                  <LevelPill level={user.level} compact />
                </small>
              </span>
            </Link>
            <button type="button" className="icon-btn" onClick={() => void logout()} aria-label="Cerrar sesión" title="Cerrar sesión">
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>

      <div className="app-main">
        <header className="mobile-topbar">
          <Link to="/" aria-label="Inicio">
            <Logo compact />
          </Link>
          <div className="mobile-top-actions">
            <Link to="/perfil" className="mobile-user">
              <Avatar name={user.name} size={34} />
            </Link>
            <Link to="/mas" className="icon-btn" aria-label="Más opciones">
              <Menu size={20} />
            </Link>
          </div>
        </header>

        <main className="page">
          <Outlet />
        </main>

        <footer className="app-footer">
          <span className="footer-mark">
            <ShieldCheck size={15} /> MEDIQUIZ
          </span>
          <p>
            Material de estudio y consulta. No sustituye guías clínicas, prescripciones ni la valoración de un profesional de la salud.
          </p>
          <span className="footer-source">Catálogo inicial: documento de claves proporcionado (63 registros).</span>
        </footer>
      </div>

      <nav className="bottom-nav" aria-label="Navegación móvil">
        <NavLink to="/" end className={({ isActive }) => (isActive ? "is-active" : "")}>
          <Home size={21} />
          <span>Inicio</span>
        </NavLink>
        <NavLink to="/estudiar" className={({ isActive }) => (isActive ? "is-active" : "")}>
          <Layers size={21} />
          <span>Estudiar</span>
        </NavLink>
        <NavLink to="/quiz" className={({ isActive }) => (isActive ? "is-active" : "")}>
          <Zap size={21} />
          <span>Quiz</span>
        </NavLink>
        <NavLink to="/catalogo" className={({ isActive }) => (isActive ? "is-active" : "")}>
          <BookOpen size={21} />
          <span>Catálogo</span>
        </NavLink>
        <NavLink to="/mas" className={() => (moreActive || location.pathname === "/mas" ? "is-active" : "")}>
          <MoreHorizontal size={21} />
          <span>Más</span>
        </NavLink>
      </nav>
    </div>
  );
}

export function MorePage() {
  const { user } = useAuth();
  const links = [
    { to: "/juegos", label: "Juegos", detail: "Contrarreloj y reto diario", icon: Gamepad2, tone: "amber" },
    { to: "/experto", label: "Modo experto", detail: "Presentaciones y concentraciones", icon: FlaskConical, tone: "violet" },
    { to: "/estadisticas", label: "Estadísticas", detail: "Tu progreso, errores e insignias", icon: BarChart3, tone: "blue" },
    { to: "/comunidad", label: "Comunidad", detail: "Clasificación y reto semanal", icon: Trophy, tone: "green" },
    { to: "/perfil", label: "Mi perfil", detail: "Cuenta, sonido y seguridad", icon: UserRound, tone: "violet" },
  ];
  if (user?.role === "admin") {
    links.push({ to: "/admin", label: "Administración", detail: "Catálogo, importación e invitaciones", icon: Settings, tone: "rose" });
  }
  return (
    <div className="more-page">
      <div className="page-head">
        <div>
          <span className="eyebrow">Menú</span>
          <h1>Más opciones</h1>
          <p>Todo lo que necesitas para seguir avanzando.</p>
        </div>
      </div>
      <div className="more-list">
        {links.map(({ to, label, detail, icon: Icon, tone }) => (
          <Link key={to} to={to} className="more-link">
            <span className={`more-icon tone-${tone}`}>
              <Icon size={21} />
            </span>
            <span className="more-copy">
              <strong>{label}</strong>
              <small>{detail}</small>
            </span>
            <ChevronRight size={18} />
          </Link>
        ))}
      </div>
      <div className="more-note">
        <ShieldCheck size={16} />
        <p>MEDIQUIZ es una herramienta de memorización. No se usa para prescribir ni para sustituir tratamientos.</p>
      </div>
    </div>
  );
}

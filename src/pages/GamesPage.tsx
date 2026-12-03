import { Link } from "react-router-dom";
import {
  ArrowRight,
  Clock3,
  Flame,
  Gamepad2,
  Grid2X2,
  HeartPulse,
  Lightbulb,
  Puzzle,
  Search,
  Sparkles,
  Target,
  Trophy,
  Zap,
} from "lucide-react";
import { useApiQuery } from "../lib/useApiQuery";
import type { Stats } from "../lib/types";
import { Card, PageHeader, Pill } from "../components/ui";

const games = [
  {
    to: "/juegos/contrarreloj",
    title: "Contrarreloj",
    description: "60 segundos, preguntas encadenadas y combos. Cada acierto cuenta para tu récord.",
    icon: Clock3,
    tone: "amber",
    meta: "60 s",
  },
  {
    to: "/juegos/supervivencia",
    title: "Supervivencia",
    description: "Tres vidas, hasta 30 preguntas. El tercer error termina la partida.",
    icon: HeartPulse,
    tone: "rose",
    meta: "3 vidas",
  },
  {
    to: "/juegos/memorama",
    title: "Memorama",
    description: "Encuentra las seis parejas de clave y producto. Sin prisa, con memoria.",
    icon: Grid2X2,
    tone: "violet",
    meta: "6 parejas",
  },
  {
    to: "/juegos/parejas",
    title: "Relacionar parejas",
    description: "Une cada clave con su producto, concentración y presentación.",
    icon: Puzzle,
    tone: "blue",
    meta: "6 parejas",
  },
  {
    to: "/juegos/detecta",
    title: "Detecta el error",
    description: "Cuatro productos, una clave mal asignada. Encuéntrala antes de fallar.",
    icon: Search,
    tone: "amber",
    meta: "5 rondas",
  },
  {
    to: "/juegos/misterioso",
    title: "Medicamento misterioso",
    description: "Descubre el medicamento con pistas progresivas. Menos pistas, más mérito.",
    icon: Lightbulb,
    tone: "green",
    meta: "5 rondas",
  },
  {
    to: "/quiz?mode=daily",
    title: "Reto diario",
    description: "Cinco preguntas iguales para todo el equipo. Una oportunidad al día.",
    icon: Sparkles,
    tone: "green",
    meta: "1 al día",
  },
];

export function GamesPage() {
  const stats = useApiQuery<Stats>("/api/stats");
  const bests = useApiQuery<{ bests: Record<string, { score: number; total: number }> }>("/api/games/bests");
  const record = (game: string) => {
    if (game === "contrarreloj") {
      return stats.data?.metrics.bestTimeAttack ? `Récord ${stats.data.metrics.bestTimeAttack}` : "Sin récord";
    }
    const item = bests.data?.bests[game];
    return item && item.score ? `Récord ${item.score}` : "Sin récord";
  };

  return (
    <div className="page-stack games-page">
      <PageHeader
        eyebrow="Jugar"
        title="Juegos para memorizar"
        subtitle="Siete formas de practicar el catálogo. Todas registran tu progreso y alimentan la repetición espaciada."
        actions={<Pill tone="amber"><Trophy size={14} /> Récord contrarreloj: {stats.data?.metrics.bestTimeAttack ?? 0}</Pill>}
      />

      <section className="games-hero">
        <div className="games-hero-copy">
          <span className="hero-kicker"><span className="live-dot" /> Entrenamiento rápido</span>
          <h2>La memoria también se entrena jugando.</h2>
          <p>Elige un reto de menos de tres minutos. Cada partida suma XP, registra aciertos y errores, y actualiza tu repaso inteligente.</p>
          <div className="hero-actions">
            <Link to="/juegos/contrarreloj" className="btn btn-primary btn-lg"><Clock3 size={18} /> Jugar contrarreloj</Link>
            <Link to="/juegos/supervivencia" className="btn btn-hero-ghost btn-lg"><HeartPulse size={18} /> Supervivencia</Link>
          </div>
        </div>
        <div className="games-hero-art" aria-hidden="true">
          <div className="games-dial"><span>60</span><small>seg</small></div>
          <div className="games-chip games-chip-one"><Flame size={16} /> combo ×6</div>
          <div className="games-chip games-chip-two"><Target size={16} /> +80 XP</div>
          <div className="games-chip games-chip-three"><Gamepad2 size={16} /> 7 modos</div>
        </div>
      </section>

      <div className="games-section-head">
        <div><h2>Todos los juegos</h2><p>Sin botones de relleno: todos están operativos.</p></div>
        <Pill tone="green"><Zap size={13} /> Progreso compartido</Pill>
      </div>

      <div className="games-available games-all">
        {games.map(({ to, title, description, icon: Icon, tone, meta }) => (
          <Link to={to} className={`game-card game-card-live game-${tone}`} key={to}>
            <div className="game-card-top">
              <span className={`game-icon tone-${tone}`}><Icon size={24} /></span>
              <Pill tone="green" dot>Disponible</Pill>
            </div>
            <h3>{title}</h3>
            <p>{description}</p>
            <div className="game-meta">
              <span><Target size={14} /> {meta}</span>
              {to !== "/quiz?mode=daily" ? <span className="game-record">{record(to.split("/").pop() ?? "")}</span> : null}
              <span className="game-cta">Jugar <ArrowRight size={15} /></span>
            </div>
          </Link>
        ))}
      </div>

      <Card className="games-info-card">
        <span className="games-info-icon"><Sparkles size={22} /></span>
        <div>
          <h3>¿Cómo se registra?</h3>
          <p>Las parejas acertadas, las respuestas y los errores se guardan por medicamento. El juego completo suma XP extra y aparece en tus estadísticas. En supervivencia y contrarreloj las preguntas son estándar: clave ↔ producto con presentación y cantidad.</p>
        </div>
      </Card>

      <div className="games-footnote">
        <Gamepad2 size={18} />
        <p>Los juegos usan el mismo catálogo. No hay preguntas con dos respuestas correctas ni presentaciones tratadas como equivalentes.</p>
      </div>
    </div>
  );
}

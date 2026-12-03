import { useEffect } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Brain,
  CalendarDays,
  Clock3,
  Flame,
  Medal,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  Zap,
} from "lucide-react";
import { useApiQuery } from "../lib/useApiQuery";
import { formatDateTime, humanDuration, percent, plural } from "../lib/format";
import type { Stats } from "../lib/types";
import {
  BadgeMedallion,
  Button,
  Card,
  EmptyState,
  ErrorState,
  PageHeader,
  PageSkeleton,
  Pill,
  ProgressBar,
  Ring,
  SectionTitle,
  StatCard,
} from "../components/ui";

export function StatsPage() {
  const query = useApiQuery<Stats>("/api/stats");
  const stats = query.data;

  useEffect(() => {
    if (window.location.hash === "#logros") {
      window.setTimeout(() => document.getElementById("logros")?.scrollIntoView({ behavior: "smooth", block: "start" }), 250);
    }
  }, [stats]);

  if (query.loading) return <PageSkeleton />;
  if (query.error || !stats) return <ErrorState message={query.error ?? "No se pudieron cargar tus estadísticas."} onRetry={query.refresh} />;

  const m = stats.metrics;
  const mastery = percent(m.mastered, m.totalMeds);
  const accuracy = m.accuracy;
  const weeklyMax = Math.max(1, ...stats.weekly.map((day) => day.reviews));
  const earnedCount = stats.badges.filter((badge) => badge.earnedAt).length;

  return (
    <div className="page-stack stats-page">
      <PageHeader
        eyebrow="Mi progreso"
        title="Estadísticas personales"
        subtitle="Lo que has construido, lo que necesitas reforzar y cuánto has avanzado esta semana."
        actions={<Link to="/estudiar?source=weak"><Button variant="secondary" icon={<Brain size={17} />}>Repasar puntos débiles</Button></Link>}
      />

      <section className="stats-hero">
        <div className="stats-hero-main">
          <div>
            <span className="eyebrow">Nivel actual</span>
            <h2>{stats.level.number} · {stats.level.name}</h2>
            <p>{stats.level.nextXp - stats.level.xp} XP para el siguiente nivel. Cada respuesta cuenta.</p>
            <div className="level-bar">
              <ProgressBar value={stats.level.progress * 100} tone="green" height={9} />
              <span>{stats.level.xp} / {stats.level.nextXp} XP</span>
            </div>
          </div>
          <div className="stats-hero-side">
            <div><strong>#{stats.ranks.week}</strong><span>Ranking semanal</span></div>
            <div><strong>#{stats.ranks.all}</strong><span>Ranking general</span></div>
            <div><strong>{m.xpWeek}</strong><span>XP esta semana</span></div>
          </div>
        </div>
        <div className="stats-hero-ring">
          <Ring value={mastery} size={132} stroke={10} label={`${mastery}%`} sublabel="dominado" tone="green" />
        </div>
      </section>

      <div className="stats-grid">
        <StatCard icon={<Brain size={20} />} label="Claves estudiadas" value={m.started} hint={`de ${m.totalMeds} del catálogo`} tone="blue" />
        <StatCard icon={<Trophy size={20} />} label="Medicamentos dominados" value={m.mastered} hint={`${mastery}% del total`} tone="green" />
        <StatCard icon={<Target size={20} />} label="Precisión general" value={`${accuracy}%`} hint={`${m.correctAttempts} de ${m.totalAttempts} respuestas`} tone="amber" />
        <StatCard icon={<Flame size={20} />} label="Racha actual" value={`${m.streak} d`} hint={`Récord: ${plural(m.longestStreak, "día", "días")}`} tone="rose" />
        <StatCard icon={<Clock3 size={20} />} label="Tiempo de estudio" value={humanDuration(m.timeSeconds)} hint={`${plural(m.activeDays, "día activo", "días activos")}`} tone="violet" />
        <StatCard icon={<Zap size={20} />} label="Experiencia total" value={`${m.xpTotal} XP`} hint="Nivel y logros" tone="blue" />
      </div>

      <div className="stats-two-col">
        <Card className="chart-card">
          <SectionTitle title="Evolución semanal" subtitle="Últimos 7 días" action={<span className="chart-total">{m.reviews} repasos</span>} />
          <div className="bar-chart bar-chart-large">
            {stats.weekly.map((day) => (
              <div className="bar-col" key={day.day} title={`${day.label}: ${day.reviews} repasos · ${day.correct} aciertos`}>
                <span className="bar-value">{day.reviews || ""}</span>
                <div className="bar-track">
                  <span className="bar-fill" style={{ height: `${day.reviews ? Math.max(7, (day.reviews / weeklyMax) * 100) : 0}%` }} />
                  <span className="bar-fill bar-fill-correct" style={{ height: `${day.correct ? Math.max(0, (day.correct / weeklyMax) * 100) : 0}%` }} />
                </div>
                <span className="bar-label">{day.label}</span>
              </div>
            ))}
          </div>
          <div className="chart-legend">
            <span><i className="legend-swatch swatch-total" /> Repasos</span>
            <span><i className="legend-swatch swatch-correct" /> Aciertos</span>
            <span className="chart-foot-note"><TrendingUp size={14} /> {m.xpWeek} XP esta semana</span>
          </div>
        </Card>

        <Card className="mastery-card">
          <SectionTitle title="Distribución del dominio" subtitle="Estado de las 63 claves" />
          <div className="mastery-row mastery-row-large">
            <div className="mastery-donut" style={{ "--value": `${mastery * 3.6}deg` } as React.CSSProperties}>
              <span>{mastery}%</span>
            </div>
            <div className="mastery-legend">
              <span><i className="dot dot-green" /> Dominadas <strong>{m.mastered}</strong></span>
              <span><i className="dot dot-blue" /> Aprendiendo <strong>{m.learning}</strong></span>
              <span><i className="dot dot-slate" /> Sin empezar <strong>{m.untracked}</strong></span>
            </div>
          </div>
          <div className="mastery-foot">
            <div><strong>{m.due}</strong><span>Pendientes hoy</span></div>
            <div><strong>{m.dailyResults}</strong><span>Retos diarios</span></div>
            <div><strong>{m.bestTimeAttack}</strong><span>Récord contrarreloj</span></div>
          </div>
        </Card>
      </div>

      <div className="stats-two-col">
        <Card className="errors-card">
          <SectionTitle
            title="Historial de errores"
            subtitle="Las claves que más se te resisten"
            action={stats.errors.length ? <Link to="/estudiar?source=weak" className="text-link">Repasar <ArrowRight size={15} /></Link> : null}
          />
          {stats.errors.length ? (
            <div className="error-list">
              {stats.errors.map((error) => (
                <Link to={`/catalogo?q=${encodeURIComponent(error.clave)}`} className="error-row" key={error.medicationId}>
                  <span className="error-key">{error.clave}</span>
                  <span className="error-name"><strong>{error.nombre}</strong><small>{error.concentracion || "Concentración no indicada"} · {error.presentacion || "Sin presentación"}{error.cantidad ? ` · ${error.cantidad}` : ""}</small></span>
                  <span className="error-count">{error.errors} fallo{error.errors === 1 ? "" : "s"}</span>
                  <ArrowRight size={15} />
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState icon={<Target size={22} />} title="Sin errores registrados" message="Cuando falles una pregunta, aparecerá aquí para que puedas reforzarla." />
          )}
        </Card>

        <Card className="streak-card">
          <div className="streak-icon"><Flame size={30} /></div>
          <span className="eyebrow">Constancia</span>
          <h2>{m.streak === 1 ? "1 día seguido" : `${m.streak} días seguidos`}</h2>
          <p>La racha se mantiene si estudias al menos una vez al día. Tu récord es de {plural(m.longestStreak, "día", "días")}.</p>
          <div className="streak-week">
            {stats.weekly.map((day) => (
              <span key={day.day} className={day.reviews > 0 ? "is-active" : ""} title={`${day.label}: ${day.reviews} repasos`}>
                {day.label.slice(0, 1)}
              </span>
            ))}
          </div>
          <div className="streak-stats">
            <span><CalendarDays size={15} /> {plural(m.activeDays, "día activo", "días activos")}</span>
            <span><Zap size={15} /> {m.reviews} respuestas</span>
          </div>
          <Link to="/estudiar"><Button full icon={<Brain size={17} />}>Mantener la racha</Button></Link>
        </Card>
      </div>

      <Card className="badges-card" id="logros">
        <SectionTitle
          title="Insignias y logros"
          subtitle={`${earnedCount} de ${stats.badges.length} desbloqueadas`}
          action={<Pill tone="amber"><Medal size={14} /> Nivel {stats.level.number}</Pill>}
        />
        <div className="badges-grid">
          {stats.badges.map((badge) => (
            <div className={`badge-tile ${badge.earnedAt ? "is-earned" : "is-locked"}`} key={badge.id}>
              <BadgeMedallion badge={badge} earned={Boolean(badge.earnedAt)} size={56} />
              <div>
                <strong>{badge.title}</strong>
                <p>{badge.description}</p>
                <small>{badge.earnedAt ? `Obtenida el ${formatDateTime(badge.earnedAt)}` : "Aún bloqueada"}</small>
              </div>
            </div>
          ))}
        </div>
        <div className="badges-foot">
          <Sparkles size={16} />
          <span>Las insignias se otorgan automáticamente al alcanzar cada meta. No se pueden comprar ni intercambiar.</span>
        </div>
      </Card>
    </div>
  );
}

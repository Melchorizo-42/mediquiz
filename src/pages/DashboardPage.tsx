import { Link } from "react-router-dom";
import {
  ArrowRight,
  BookOpen,
  Brain,
  CalendarCheck2,
  ChevronRight,
  Flame,
  Gamepad2,
  Layers,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  Zap,
} from "lucide-react";
import { useAuth } from "../lib/AuthContext";
import { useApiQuery } from "../lib/useApiQuery";
import { firstName, greeting, percent, plural, todayLong } from "../lib/format";
import type { DailyStatus, Stats } from "../lib/types";
import { Avatar, BadgeMedallion, Button, Card, ErrorState, LevelPill, PageSkeleton, Pill, ProgressBar, Ring, SectionTitle, StatCard } from "../components/ui";

export function DashboardPage() {
  const { user } = useAuth();
  const statsQuery = useApiQuery<Stats>("/api/stats");
  const dailyQuery = useApiQuery<DailyStatus>("/api/quiz/daily-status");
  const stats = statsQuery.data;
  const daily = dailyQuery.data;

  if (statsQuery.loading) return <PageSkeleton />;
  if (statsQuery.error || !stats) return <ErrorState message={statsQuery.error ?? "No se pudieron cargar tus estadísticas."} onRetry={statsQuery.refresh} />;

  const m = stats.metrics;
  const masteryPercent = percent(m.mastered, m.totalMeds);
  const pending = Math.max(0, m.totalMeds - m.mastered);
  const earned = stats.badges.filter((b) => b.earnedAt);
  const weeklyMax = Math.max(1, ...stats.weekly.map((d) => d.reviews));
  const dueOrNew = m.due + m.new;

  return (
    <div className="dashboard page-stack">
      <header className="dash-greeting">
        <div>
          <span className="eyebrow">{todayLong()}</span>
          <h1>
            {greeting()}, {firstName(user?.name ?? "")} <span className="wave">👋</span>
          </h1>
          <p>Un repaso corto hoy es una clave más segura mañana.</p>
        </div>
        <div className="greeting-side">
          <Pill tone="green" dot><Flame size={14} /> {m.streak} {m.streak === 1 ? "día" : "días"} de racha</Pill>
          <LevelPill level={stats.level} />
        </div>
      </header>

      <section className="hero-card">
        <div className="hero-glow" aria-hidden="true" />
        <div className="hero-ecg" aria-hidden="true">
          <svg viewBox="0 0 520 130" preserveAspectRatio="none">
            <path d="M0 80h90l18-4 16-38 20 76 18-34h52l20-6 18-50 22 92 18-38h74l18-8 16-28 20 66 18-30h82" />
          </svg>
        </div>
        <div className="hero-copy">
          <span className="hero-kicker"><span className="live-dot" /> Tu entrenamiento de claves</span>
          <h2>
            {m.mastered === 0 ? "Tu memoria clínica empieza hoy." : m.streak > 1 ? "La constancia está dando resultados." : "Cada repaso cuenta."}
          </h2>
          <p>
            {m.due > 0
              ? `Tienes ${m.due} ${m.due === 1 ? "clave" : "claves"} lista${m.due === 1 ? "" : "s"} para repasar y ${m.new} por descubrir.`
              : m.new > 0
                ? `Hay ${m.new} claves nuevas esperando. Empieza con una sesión corta de 10 tarjetas.`
                : "Has visto todo el catálogo. Refuerza con un quiz y sube tu precisión."}
          </p>
          <div className="hero-actions">
            <Link to="/estudiar">
              <Button size="lg" icon={<Layers size={18} />}>Continuar estudiando</Button>
            </Link>
            <Link to="/quiz?mode=daily">
              <Button size="lg" variant="hero-ghost" icon={<CalendarCheck2 size={18} />}>Reto diario</Button>
            </Link>
          </div>
          <div className="hero-meta">
            <span><Target size={15} /> {m.accuracy}% de aciertos</span>
            <span><Flame size={15} /> {m.reviews} respuestas registradas</span>
            <span><Trophy size={15} /> #{stats.ranks.week} esta semana</span>
          </div>
        </div>
        <div className="hero-progress">
          <Ring value={masteryPercent} size={158} stroke={11} label={`${masteryPercent}%`} sublabel="del catálogo dominado" tone="green" />
          <div className="hero-progress-caption">
            <strong>{m.mastered} de {m.totalMeds}</strong>
            <span>claves dominadas</span>
          </div>
          <div className="hero-level">
            <div className="hero-level-row">
              <span>Nivel {stats.level.number} · {stats.level.name}</span>
              <span>{stats.level.xp} XP</span>
            </div>
            <ProgressBar value={stats.level.progress * 100} tone="green" height={7} />
            <small>{stats.level.nextXp - stats.level.xp} XP para el siguiente nivel</small>
          </div>
        </div>
      </section>

      <div className="stats-grid">
        <StatCard icon={<BookOpen size={21} />} label="Claves disponibles" value={m.totalMeds} hint="Catálogo inicial" tone="blue" />
        <StatCard icon={<Brain size={21} />} label="Medicamentos dominados" value={m.mastered} hint={`${masteryPercent}% del total`} tone="green" />
        <StatCard icon={<Target size={21} />} label="Por dominar" value={pending} hint={`${plural(m.due, "pendiente", "pendientes")} de repaso hoy`} tone="amber" />
        <StatCard icon={<Flame size={21} />} label="Racha de estudio" value={`${m.streak} d`} hint={`Récord: ${plural(m.longestStreak, "día", "días")}`} tone="rose" />
      </div>

      <div className="dash-actions-grid">
        <Card className="quick-card">
          <div className="quick-head">
            <div>
              <span className="eyebrow">Empieza aquí</span>
              <h2>¿Qué quieres practicar?</h2>
            </div>
            <span className="quick-count">{dueOrNew} por ver</span>
          </div>
          <div className="quick-grid">
            <Link to="/estudiar" className="quick-tile quick-blue">
              <span className="quick-icon"><Layers size={22} /></span>
              <span className="quick-copy"><strong>Flashcards</strong><small>Voltea, recuerda y califica</small></span>
              <ArrowRight size={17} />
            </Link>
            <Link to="/quiz" className="quick-tile quick-violet">
              <span className="quick-icon"><Zap size={22} /></span>
              <span className="quick-copy"><strong>Quiz</strong><small>10 preguntas con explicación</small></span>
              <ArrowRight size={17} />
            </Link>
            <Link to="/catalogo" className="quick-tile quick-teal">
              <span className="quick-icon"><BookOpen size={22} /></span>
              <span className="quick-copy"><strong>Catálogo</strong><small>Busca por clave o nombre</small></span>
              <ArrowRight size={17} />
            </Link>
            <Link to="/juegos" className="quick-tile quick-amber">
              <span className="quick-icon"><Gamepad2 size={22} /></span>
              <span className="quick-copy"><strong>Juegos</strong><small>Contrarreloj y reto diario</small></span>
              <ArrowRight size={17} />
            </Link>
          </div>
        </Card>

        <Card className={`daily-card ${daily?.completed ? "is-done" : ""}`}>
          <span className="daily-badge"><Sparkles size={15} /> Reto diario</span>
          {daily?.completed && daily.result ? (
            <>
              <h2>Reto completado</h2>
              <div className="daily-score">
                <strong>{daily.result.score}<span>/{daily.result.total}</span></strong>
                <span>{daily.result.percent}% de aciertos</span>
              </div>
              <p>Vuelve mañana para mantener la racha. Mientras tanto, puedes repasar tus claves débiles.</p>
              <Link to="/estudiar?source=weak" className="daily-link">
                Repasar mis errores <ChevronRight size={16} />
              </Link>
            </>
          ) : (
            <>
              <h2>5 preguntas. Una sola oportunidad.</h2>
              <p>El mismo reto para todo el equipo. Acierta, gana XP y defiende tu lugar en la clasificación.</p>
              <div className="daily-perks">
                <span><Zap size={14} /> +25 XP extra</span>
                <span><Flame size={14} /> Cuenta para la racha</span>
              </div>
              <Link to="/quiz?mode=daily">
                <Button full icon={<ArrowRight size={17} />}>Hacer el reto de hoy</Button>
              </Link>
            </>
          )}
        </Card>
      </div>

      <div className="dash-lower-grid">
        <Card className="chart-card">
          <SectionTitle
            title="Tu semana"
            subtitle="Repasos por día"
            action={<span className="chart-total">{m.reviews} en total</span>}
          />
          <div className="bar-chart">
            {stats.weekly.map((day) => (
              <div className="bar-col" key={day.day} title={`${day.label}: ${day.reviews} repasos · ${day.xp} XP`}>
                <span className="bar-value">{day.reviews || ""}</span>
                <div className="bar-track">
                  <span className="bar-fill" style={{ height: `${day.reviews ? Math.max(6, (day.reviews / weeklyMax) * 100) : 0}%` }} />
                </div>
                <span className="bar-label">{day.label}</span>
              </div>
            ))}
          </div>
          <div className="chart-foot">
            <span><TrendingUp size={15} /> {m.xpWeek} XP esta semana</span>
            <Link to="/estadisticas">Ver estadísticas <ChevronRight size={15} /></Link>
          </div>
        </Card>

        <Card className="progress-card">
          <SectionTitle title="Tu dominio" subtitle="Distribución del catálogo" />
          <div className="mastery-row">
            <div className="mastery-donut" style={{ "--value": `${masteryPercent * 3.6}deg` } as React.CSSProperties}>
              <span>{masteryPercent}%</span>
            </div>
            <div className="mastery-legend">
              <span><i className="dot dot-green" /> Dominadas <strong>{m.mastered}</strong></span>
              <span><i className="dot dot-blue" /> Aprendiendo <strong>{m.learning}</strong></span>
              <span><i className="dot dot-slate" /> Sin empezar <strong>{m.untracked}</strong></span>
            </div>
          </div>
          <div className="rank-mini">
            <span className="rank-mini-icon"><Trophy size={18} /></span>
            <div><strong>#{stats.ranks.week} en la clasificación semanal</strong><small>Compite de forma amistosa con tu equipo</small></div>
            <Link to="/comunidad" aria-label="Ir a comunidad"><ChevronRight size={17} /></Link>
          </div>
        </Card>
      </div>

      <Card className="badges-strip">
        <div className="badges-strip-head">
          <div>
            <h2>Logros recientes</h2>
            <p>{earned.length ? `${earned.length} de ${stats.badges.length} insignias desbloqueadas` : "Tu primera insignia está a un repaso de distancia"}</p>
          </div>
          <Link to="/estadisticas#logros" className="text-link">Ver todas <ArrowRight size={15} /></Link>
        </div>
        <div className="badges-row">
          {earned.length ? (
            [...earned].reverse().slice(0, 4).map((badge) => (
              <div className="badge-mini" key={badge.id}>
                <BadgeMedallion badge={badge} size={46} />
                <span><strong>{badge.title}</strong><small>{badge.description}</small></span>
              </div>
            ))
          ) : (
            <div className="badges-empty">
              <span className="badge-medallion tone-blue is-locked"><Sparkles size={22} /></span>
              <p>Completa tu primer repaso para desbloquear <strong>Primer paso</strong>.</p>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}

import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Brain,
  Check,
  ChevronRight,
  CircleHelp,
  Layers,
  RotateCcw,
  Sparkles,
  Target,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { api, ApiError } from "../lib/api";
import { useApiQuery } from "../lib/useApiQuery";
import { useSound } from "../lib/SoundContext";
import { useToast } from "../lib/ToastContext";
import { useStudyTimer } from "../lib/useStudyTimer";
import { dueLabel, humanDuration, plural } from "../lib/format";
import type { Badge, CardMode, DeckCard, DeckResponse, DeckSource, ReviewResponse, Stats } from "../lib/types";
import {
  BadgeMedallion,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  KeyBadge,
  PageHeader,
  Pill,
  ProgressBar,
  Segmented,
  Skeleton,
} from "../components/ui";

type Phase = "setup" | "loading" | "session" | "summary";
type StudyLevel = "estandar" | "experto";
type FlashMode = "mixto" | "clave" | "producto" | "experto_mixto" | "experto_presentacion" | "experto_concentracion";

interface GradeLog {
  grade: 1 | 2 | 3;
  xp: number;
}

const STANDARD_MODES: Array<{ value: FlashMode; label: string; description: string; icon: typeof Layers }> = [
  { value: "mixto", label: "Modo mixto", description: "Clave ↔ producto, con presentación y cantidad.", icon: Sparkles },
  { value: "clave", label: "Clave → producto", description: "Mira la clave y recuerda el producto completo.", icon: Target },
  { value: "producto", label: "Producto → clave", description: "Mira el producto con presentación y cantidad.", icon: Brain },
];

const EXPERT_MODES: Array<{ value: FlashMode; label: string; description: string; icon: typeof Layers }> = [
  { value: "experto_mixto", label: "Experto mixto", description: "Presentación o concentración, sin el producto.", icon: Sparkles },
  { value: "experto_presentacion", label: "Clave → presentación", description: "Solo presentación y cantidad.", icon: Layers },
  { value: "experto_concentracion", label: "Clave → concentración", description: "Solo la concentración.", icon: Target },
];

const MODE_LABEL: Record<CardMode, string> = {
  clave: "Clave → producto",
  producto: "Producto → clave",
  experto_presentacion: "Clave → presentación",
  experto_concentracion: "Clave → concentración",
};

const SOURCE_OPTIONS: Array<{ value: DeckSource; label: string; description: string }> = [
  { value: "smart", label: "Repaso inteligente", description: "Prioriza pendientes, errores y claves nuevas." },
  { value: "due", label: "Pendientes de hoy", description: "Solo tarjetas programadas para repasar." },
  { value: "weak", label: "Mis puntos débiles", description: "Las claves que más has fallado." },
  { value: "nuevo", label: "Sin empezar", description: "Todas las claves que aún no has visto." },
  { value: "todos", label: "Todo el catálogo", description: "Mezcla aleatoria de las 63 claves." },
];

const SOURCE_LABEL: Record<DeckCard["reason"], string> = {
  repaso: "Repaso programado",
  nuevo: "Clave nueva",
  confuso: "Punto débil",
  practica: "Práctica libre",
};

function cardFront(mode: CardMode, med: DeckCard["med"]) {
  if (mode === "clave" || mode === "experto_presentacion" || mode === "experto_concentracion") {
    return (
      <>
        <span className="flash-label">Clave</span>
        <span className="flash-key">{med.clave}</span>
        <span className="flash-question">
          {mode === "experto_presentacion"
            ? "¿Qué presentación y cantidad corresponden a esta clave?"
            : mode === "experto_concentracion"
              ? "¿Qué concentración corresponde a esta clave?"
              : "¿Qué producto corresponde a esta clave? Incluye presentación y cantidad."}
        </span>
      </>
    );
  }
  return (
    <>
      <span className="flash-label">Producto</span>
      <span className="flash-title">{med.nombre}</span>
      <span className="flash-sub">
        {med.concentracion || "Concentración no indicada"} · {med.presentacion || "Presentación por completar"}
        {med.cantidad ? ` · ${med.cantidad}` : ""}
      </span>
      <span className="flash-question">¿Cuál es la clave de este producto?</span>
    </>
  );
}

function cardBack(med: DeckCard["med"]) {
  return (
    <div className="flash-back">
      <span className="flash-label">Ficha completa</span>
      <div className="flash-back-head">
        <KeyBadge size="lg">{med.clave}</KeyBadge>
        <strong>{med.nombre}</strong>
      </div>
      <div className="flash-back-grid">
        <div><span>Concentración</span><strong>{med.concentracion || "No indicada"}</strong></div>
        <div><span>Presentación</span><strong>{med.presentacion || "Por completar"}</strong></div>
        <div><span>Cantidad</span><strong>{med.cantidad || "No indicada"}</strong></div>
      </div>
    </div>
  );
}

export function FlashcardsPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { play, enabled, toggle } = useSound();
  const toast = useToast();
  const [phase, setPhase] = useState<Phase>("setup");
  const [level, setLevel] = useState<StudyLevel>(() => (params.get("nivel") === "experto" ? "experto" : "estandar"));
  const [mode, setMode] = useState<FlashMode>(() => (params.get("nivel") === "experto" ? "experto_mixto" : "mixto"));
  const [source, setSource] = useState<DeckSource>(() => {
    const value = params.get("source");
    return value === "due" || value === "weak" || value === "nuevo" || value === "todos" ? value : "smart";
  });
  const [limit, setLimit] = useState(10);
  const [deck, setDeck] = useState<DeckResponse | null>(null);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [logs, setLogs] = useState<GradeLog[]>([]);
  const [xp, setXp] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [newBadges, setNewBadges] = useState<Badge[]>([]);
  const [exitOpen, setExitOpen] = useState(false);
  const [error, setError] = useState("");
  const [xpPop, setXpPop] = useState<number | null>(null);
  const statsQuery = useApiQuery<Stats>(phase === "setup" ? "/api/stats" : null);
  const stats = statsQuery.data;
  const nivelParam = params.get("nivel") ?? "";

  useEffect(() => {
    const nextLevel: StudyLevel = nivelParam === "experto" ? "experto" : "estandar";
    setLevel(nextLevel);
    setMode(nextLevel === "experto" ? "experto_mixto" : "mixto");
  }, [nivelParam]);

  const current = deck?.cards[index];
  useStudyTimer(phase === "session");

  useEffect(() => {
    if (phase !== "session") return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (!flipped && (event.code === "Space" || event.key === "Enter")) {
        event.preventDefault();
        setFlipped(true);
        play("flip");
        return;
      }
      if (flipped && ["1", "2", "3"].includes(event.key)) {
        event.preventDefault();
        void grade(Number(event.key) as 1 | 2 | 3);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const start = async () => {
    setPhase("loading");
    setError("");
    try {
      const data = await api.get<DeckResponse>(`/api/study/deck?mode=${mode}&source=${source}&limit=${limit}`);
      setDeck(data);
      setIndex(0);
      setFlipped(false);
      setLogs([]);
      setXp(0);
      setNewBadges([]);
      if (!data.cards.length) {
        setPhase("setup");
        toast.info("No hay tarjetas en este mazo", "Prueba con «Repaso inteligente» o «Todo el catálogo».");
        return;
      }
      setPhase("session");
    } catch (err) {
      setPhase("setup");
      toast.error("No se pudo preparar el mazo", err instanceof ApiError ? err.message : "Intenta de nuevo.");
    }
  };

  const grade = useCallback(
    async (value: 1 | 2 | 3) => {
      if (!current || submitting || !flipped) return;
      setSubmitting(true);
      try {
        const result = await api.post<ReviewResponse>("/api/study/review", {
          medicationId: current.med.id,
          grade: value,
          mode: current.mode,
        });
        setXp((v) => v + result.xp);
        setXpPop(result.xp);
        window.setTimeout(() => setXpPop(null), 950);
        if (result.newBadges.length) {
          setNewBadges((badges) => [...badges, ...result.newBadges]);
          toast.badges(result.newBadges);
        }
        setLogs((old) => [...old, { grade: value, xp: result.xp }]);
        if (value === 3) play("correct");
        else if (value === 1) play("wrong");
        else play("click");
        if (index + 1 >= (deck?.cards.length ?? 0)) {
          setPhase("summary");
          setSubmitting(false);
          play("win");
          setFlipped(false);
        } else {
          window.setTimeout(() => {
            setIndex((v) => v + 1);
            setFlipped(false);
            setSubmitting(false);
          }, 320);
        }
      } catch (err) {
        setSubmitting(false);
        toast.error("No se pudo guardar tu respuesta", err instanceof ApiError ? err.message : "Revisa tu conexión.");
      }
    },
    [current, submitting, flipped, index, deck, play, toast],
  );

  const summary = useMemo(() => {
    const perfect = logs.filter((l) => l.grade === 3).length;
    const learning = logs.filter((l) => l.grade === 2).length;
    const forgot = logs.filter((l) => l.grade === 1).length;
    return { perfect, learning, forgot, total: logs.length };
  }, [logs]);

  if (phase === "setup") {
    return (
      <div className="page-stack flashcards-page">
        <PageHeader
          eyebrow="Estudiar"
          title="Flashcards"
          subtitle="Modo estándar: clave ↔ producto con presentación y cantidad. El modo experto pregunta solo presentación o concentración."
          actions={
            <div className="page-actions">
              <Link to="/experto"><Button variant="ghost" icon={<Sparkles size={16} />}>Modo experto</Button></Link>
              <Button variant="ghost" icon={enabled ? <Volume2 size={17} /> : <VolumeX size={17} />} onClick={toggle}>{enabled ? "Sonido activo" : "Sonido apagado"}</Button>
            </div>
          }
        />

        <div className="study-setup-grid">
          <Card className="study-config">
            <div className="config-block">
              <span className="config-step">01</span>
              <div className="config-head">
                <h3>Elige el nivel</h3>
                <p>Estándar para el producto completo; experto para presentación o concentración.</p>
              </div>
              <Segmented
                value={level}
                ariaLabel="Nivel de las flashcards"
                onChange={(value) => {
                  const next = value as StudyLevel;
                  setLevel(next);
                  setMode(next === "experto" ? "experto_mixto" : "mixto");
                }}
                options={[
                  { value: "estandar", label: "Estándar" },
                  { value: "experto", label: "Experto" },
                ]}
              />
              <div className="option-cards">
                {(level === "experto" ? EXPERT_MODES : STANDARD_MODES).map((option) => {
                  const Icon = option.icon;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      className={`option-card ${mode === option.value ? "is-active" : ""}`}
                      onClick={() => setMode(option.value)}
                      aria-pressed={mode === option.value}
                    >
                      <span className="option-icon"><Icon size={19} /></span>
                      <span><strong>{option.label}</strong><small>{option.description}</small></span>
                      <span className="radio-dot" />
                    </button>
                  );
                })}
              </div>
              {level === "experto" ? (
                <p className="expert-note"><Sparkles size={14} /> El modo experto no menciona el producto en la pregunta. Ideal para dominar presentaciones y concentraciones.</p>
              ) : null}
            </div>

            <div className="config-block">
              <span className="config-step">02</span>
              <div className="config-head">
                <h3>Elige el mazo</h3>
                <p>El repaso inteligente prioriza lo que está por vencer.</p>
              </div>
              <div className="source-chips">
                {SOURCE_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={`source-option ${source === option.value ? "is-active" : ""}`}
                    onClick={() => setSource(option.value)}
                    aria-pressed={source === option.value}
                  >
                    <strong>{option.label}</strong>
                    <small>{option.description}</small>
                  </button>
                ))}
              </div>
            </div>

            <div className="config-block config-bottom">
              <div>
                <span className="config-step">03</span>
                <div className="config-head">
                  <h3>¿Cuántas tarjetas?</h3>
                  <p>Una sesión corta también cuenta.</p>
                </div>
              </div>
              <Segmented
                value={String(limit)}
                ariaLabel="Cantidad de tarjetas"
                onChange={(value) => setLimit(Number(value))}
                options={[
                  { value: "10", label: "10" },
                  { value: "20", label: "20" },
                  { value: "30", label: "30" },
                ]}
              />
            </div>

            <Button size="lg" full onClick={() => void start()} icon={<Layers size={19} />}>
              Comenzar sesión
            </Button>
            <p className="config-footnote"><CircleHelp size={14} /> Al calificar, tu próxima repetición se programa automáticamente.</p>
          </Card>

          <aside className="study-side">
            <Card className="study-tip">
              <span className="study-tip-icon"><Sparkles size={20} /></span>
              <h3>Así funciona el repaso</h3>
              <p>Cada respuesta se convierte en una señal. Lo que fallas vuelve pronto; lo que dominas se espacia para no gastar tiempo.</p>
              <div className="tip-scale">
                <div><span className="scale-dot red" /><span><strong>No lo recuerdo</strong><small>Vuelve en 10 minutos</small></span></div>
                <div><span className="scale-dot amber" /><span><strong>Lo estoy aprendiendo</strong><small>Intervalo corto</small></span></div>
                <div><span className="scale-dot green" /><span><strong>Lo recuerdo perfectamente</strong><small>Se aleja varios días</small></span></div>
              </div>
            </Card>
            <Card className="study-due">
              <div>
                <span className="eyebrow">Tu punto de partida</span>
                <h3>{stats ? `${plural(stats.metrics.due, "pendiente", "pendientes")} hoy` : "Preparando tu repaso…"}</h3>
                {stats ? (
                  <p>{plural(stats.metrics.new, "clave nueva", "claves nuevas")} · {plural(stats.metrics.mastered, "dominada", "dominadas")} de {stats.metrics.totalMeds}</p>
                ) : <Skeleton height={16} className="w-80" />}
              </div>
              {stats ? (
                <div className="due-ring-small">
                  <ProgressBar value={(stats.metrics.mastered / Math.max(1, stats.metrics.totalMeds)) * 100} tone="green" height={7} />
                  <span>{Math.round((stats.metrics.mastered / Math.max(1, stats.metrics.totalMeds)) * 100)}% del catálogo</span>
                </div>
              ) : null}
              <Link to="/estadisticas" className="text-link">Ver mi progreso <ArrowRight size={15} /></Link>
            </Card>
          </aside>
        </div>
        {error ? <Card className="inline-error">{error}</Card> : null}
      </div>
    );
  }

  if (phase === "loading") {
    return (
      <div className="page-stack">
        <PageHeader eyebrow="Estudiar" title="Preparando tu mazo…" subtitle="Seleccionando las claves que más te convienen." />
        <Card className="study-loading"><Skeleton height={360} /><Skeleton height={60} /></Card>
      </div>
    );
  }

  if (phase === "summary") {
    const accuracy = summary.total ? Math.round(((summary.perfect + summary.learning * 0.5) / summary.total) * 100) : 0;
    return (
      <div className="page-stack session-summary-page">
        <PageHeader eyebrow="Sesión terminada" title="Buen trabajo. Sigue así." subtitle="Tu progreso ya está guardado y el próximo repaso está programado." />
        <Card className="summary-hero">
          <div className="summary-ring">
            <div className="summary-score">{summary.perfect}<span>/{summary.total}</span></div>
            <span>recordadas perfectamente</span>
          </div>
          <div className="summary-copy">
            <span className="eyebrow">Resumen de la sesión</span>
            <h2>{summary.perfect >= summary.total * 0.8 ? "Tu memoria está respondiendo." : summary.forgot > summary.perfect ? "Estas claves necesitan otra vuelta." : "Vas por buen camino."}</h2>
            <p>Calificaste {plural(summary.total, "tarjeta", "tarjetas")}. Las que marcaste como difíciles volverán antes; las seguras se espaciarán.</p>
            <div className="summary-stats">
              <div><span className="dot dot-green" /><strong>{summary.perfect}</strong><small>Perfectas</small></div>
              <div><span className="dot dot-amber" /><strong>{summary.learning}</strong><small>Aprendiendo</small></div>
              <div><span className="dot dot-rose" /><strong>{summary.forgot}</strong><small>No recordadas</small></div>
              <div><Sparkles size={16} /><strong>+{xp} XP</strong><small>Ganados</small></div>
            </div>
            <div className="summary-actions">
              <Button onClick={() => void start()} icon={<RotateCcw size={17} />}>Repetir otro mazo</Button>
              <Button variant="secondary" onClick={() => setPhase("setup")} icon={<Layers size={17} />}>Cambiar configuración</Button>
              <Button variant="ghost" onClick={() => navigate("/")}>Volver al inicio</Button>
            </div>
          </div>
        </Card>
        {newBadges.length ? (
          <Card className="summary-badges">
            <h3>Insignias desbloqueadas</h3>
            <div className="badges-row">
              {newBadges.map((badge) => (
                <div className="badge-mini" key={badge.id}>
                  <BadgeMedallion badge={badge} size={48} />
                  <span><strong>{badge.title}</strong><small>{badge.description}</small></span>
                </div>
              ))}
            </div>
          </Card>
        ) : null}
        <div className="summary-tip">
          <Target size={18} />
          <p>La constancia gana a las sesiones maratónicas. Con 10 tarjetas al día mantienes el hábito sin saturarte.</p>
        </div>
      </div>
    );
  }

  if (!current) {
    return <EmptyState icon={<Layers size={24} />} title="No hay tarjetas disponibles" message="Vuelve a configurar tu mazo." action={<Button onClick={() => setPhase("setup")}>Volver</Button>} />;
  }

  return (
    <div className="flash-session">
      <div className="session-topbar">
        <button type="button" className="text-button" onClick={() => setExitOpen(true)}><X size={16} /> Terminar</button>
        <div className="session-progress">
          <span>Tarjeta {index + 1} de {deck?.cards.length ?? 0}</span>
          <ProgressBar value={((index + (flipped ? 0.5 : 0)) / Math.max(1, deck?.cards.length ?? 1)) * 100} height={7} />
        </div>
        <div className="session-top-actions">
          <span className="xp-chip"><Sparkles size={14} /> {xp} XP</span>
          <button type="button" className="icon-btn" onClick={toggle} aria-label={enabled ? "Silenciar" : "Activar sonido"}>
            {enabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
          </button>
        </div>
      </div>

      <div className="flash-stage">
        <div className="flash-meta-row">
          <Pill tone={current.reason === "repaso" ? "blue" : current.reason === "nuevo" ? "slate" : current.reason === "confuso" ? "rose" : "green"}>
            {SOURCE_LABEL[current.reason]}
          </Pill>
          <span className="flash-mode-label">
            {MODE_LABEL[current.mode]}
            {current.mode.startsWith("experto_") ? " · Experto" : ""}
          </span>
        </div>

        <button
          type="button"
          className={`flashcard ${flipped ? "is-flipped" : ""}`}
          onClick={() => {
            if (!flipped) {
              setFlipped(true);
              play("flip");
            }
          }}
          aria-label={flipped ? "Respuesta revelada" : "Voltear tarjeta"}
        >
          <span className="flashcard-inner">
            <span className="flash-face flash-front">
              {cardFront(current.mode, current.med)}
              <span className="flash-tap"><RotateCcw size={15} /> Toca o presiona espacio para voltear</span>
            </span>
            <span className="flash-face flash-back-face">
              {cardBack(current.med)}
            </span>
          </span>
        </button>

        {flipped ? (
          <div className="grade-panel">
            <p className="grade-question">¿Qué tan bien lo recordaste?</p>
            <div className="grade-buttons">
              <button type="button" className="grade-btn grade-forgot" onClick={() => void grade(1)} disabled={submitting}>
                <span className="grade-icon"><RotateCcw size={18} /></span>
                <span><strong>No lo recuerdo</strong><small>Vuelve pronto · +2 XP</small></span>
                <kbd>1</kbd>
              </button>
              <button type="button" className="grade-btn grade-learning" onClick={() => void grade(2)} disabled={submitting}>
                <span className="grade-icon"><Brain size={18} /></span>
                <span><strong>Lo estoy aprendiendo</strong><small>Refuerza · +6 XP</small></span>
                <kbd>2</kbd>
              </button>
              <button type="button" className="grade-btn grade-perfect" onClick={() => void grade(3)} disabled={submitting}>
                <span className="grade-icon"><Check size={18} /></span>
                <span><strong>Lo recuerdo perfectamente</strong><small>Espacia · +10 XP</small></span>
                <kbd>3</kbd>
              </button>
            </div>
          </div>
        ) : (
          <div className="flip-cta">
            <Button size="lg" onClick={() => { setFlipped(true); play("flip"); }} icon={<RotateCcw size={18} />}>Voltear tarjeta</Button>
            <span>o presiona <kbd>espacio</kbd></span>
          </div>
        )}
        {xpPop ? <span className="xp-float">+{xpPop} XP</span> : null}
      </div>

      <div className="session-footer">
        <span><CircleHelp size={15} /> Califica con honestidad: así el repaso se adapta mejor.</span>
        <span>{current.med.progress.status === "nuevo" ? "Primera vez" : current.med.progress.status === "dominado" ? "Ya dominada" : `Repasos: ${current.med.progress.reps}`} · {dueLabel(current.med.progress.dueAt)}</span>
      </div>

      <ConfirmDialog
        open={exitOpen}
        title="¿Terminar la sesión?"
        message={<>Llevas {logs.length} de {deck?.cards.length ?? 0} tarjetas. Las respuestas ya guardadas se conservan.</>}
        confirmLabel="Sí, terminar"
        cancelLabel="Seguir estudiando"
        onCancel={() => setExitOpen(false)}
        onConfirm={() => {
          setExitOpen(false);
          if (logs.length) setPhase("summary");
          else setPhase("setup");
        }}
      />
    </div>
  );
}

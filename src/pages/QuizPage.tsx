import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Brain,
  CalendarCheck2,
  Check,
  ChevronRight,
  CircleHelp,
  RotateCcw,
  Sparkles,
  Target,
  Trophy,
  X,
  Zap,
} from "lucide-react";
import { api, ApiError } from "../lib/api";
import { useApiQuery } from "../lib/useApiQuery";
import { useSound } from "../lib/SoundContext";
import { useToast } from "../lib/ToastContext";
import { useStudyTimer } from "../lib/useStudyTimer";
import { todayCountdown } from "../lib/format";
import type { AnswerResponse, DailyStatus, PublicQuestion, QuizMode, QuizResult, QuizStart } from "../lib/types";
import { BadgeMedallion, Button, Card, ConfirmDialog, ErrorState, KeyBadge, PageSkeleton, Pill, ProgressBar, Ring, Segmented, Skeleton } from "../components/ui";

type Phase = "intro" | "loading" | "active" | "result";

const OPTION_LETTERS = ["A", "B", "C", "D"];

export function QuizPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const requestedDaily = params.get("mode") === "daily";
  const requestedExpert = params.get("nivel") === "experto";
  const [phase, setPhase] = useState<Phase>("intro");
  const [mode, setMode] = useState<QuizMode>(requestedDaily ? "daily" : "quiz");
  const [expert, setExpert] = useState(requestedExpert);
  const [session, setSession] = useState<QuizStart | null>(null);
  const [current, setCurrent] = useState(0);
  const [feedback, setFeedback] = useState<AnswerResponse | null>(null);
  const [answers, setAnswers] = useState<AnswerResponse[]>([]);
  const [result, setResult] = useState<QuizResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [starting, setStarting] = useState(false);
  const [exitOpen, setExitOpen] = useState(false);
  const [error, setError] = useState("");
  const questionStarted = useRef(Date.now());
  const dailyQuery = useApiQuery<DailyStatus>("/api/quiz/daily-status");
  const { play } = useSound();
  const toast = useToast();
  const daily = dailyQuery.data;
  useStudyTimer(phase === "active");

  useEffect(() => {
    if (requestedDaily) setMode("daily");
  }, [requestedDaily]);

  useEffect(() => {
    if (phase !== "active" || !session) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (feedback) {
        if (event.key === "Enter") {
          event.preventDefault();
          void next();
        }
        return;
      }
      const map: Record<string, number> = { "1": 0, "2": 1, "3": 2, "4": 3, a: 0, b: 1, c: 2, d: 3 };
      const option = map[event.key.toLowerCase()];
      if (option !== undefined) {
        event.preventDefault();
        void answer(option);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const start = async (selectedMode: QuizMode) => {
    setStarting(true);
    setError("");
    try {
      const data = await api.post<QuizStart | DailyStatus>("/api/quiz/start", { mode: selectedMode });
      if ("completed" in data && data.completed) {
        setResult(data.result ?? null);
        setMode("daily");
        setExpert(false);
        setPhase("result");
        await dailyQuery.refresh();
        return;
      }
      const quiz = data as QuizStart;
      setSession(quiz);
      setCurrent(0);
      setFeedback(null);
      setAnswers([]);
      setResult(null);
      setMode(quiz.mode);
      questionStarted.current = Date.now();
      setPhase("active");
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "No se pudo iniciar el quiz.";
      setError(message);
      toast.error("No se pudo iniciar el quiz", message);
    } finally {
      setStarting(false);
    }
  };

  const answer = async (option: number) => {
    if (!session || feedback || submitting) return;
    const question = session.questions[current];
    if (!question) return;
    setSubmitting(true);
    try {
      const data = await api.post<AnswerResponse>("/api/quiz/answer", {
        sessionId: session.sessionId,
        idx: question.idx,
        selected: option,
        responseMs: Date.now() - questionStarted.current,
      });
      setFeedback(data);
      setAnswers((old) => [...old, data]);
      if (data.correct) play("correct");
      else play("wrong");
      if (data.newBadges.length) toast.badges(data.newBadges);
    } catch (err) {
      toast.error("No se pudo registrar la respuesta", err instanceof ApiError ? err.message : "Revisa tu conexión.");
    } finally {
      setSubmitting(false);
    }
  };

  const next = async () => {
    if (!session) return;
    if (current + 1 < session.total) {
      setCurrent((value) => value + 1);
      setFeedback(null);
      questionStarted.current = Date.now();
      return;
    }
    setSubmitting(true);
    try {
      const data = await api.post<{ result: QuizResult }>("/api/quiz/finish", { sessionId: session.sessionId });
      setResult(data.result);
      setPhase("result");
      play("win");
      await dailyQuery.refresh();
    } catch (err) {
      toast.error("No se pudo cerrar el quiz", err instanceof ApiError ? err.message : "Intenta de nuevo.");
    } finally {
      setSubmitting(false);
    }
  };

  const reset = () => {
    setPhase("intro");
    setSession(null);
    setResult(null);
    setFeedback(null);
    setAnswers([]);
    setCurrent(0);
    setMode(requestedDaily ? "daily" : "quiz");
    void dailyQuery.refresh();
  };

  if (requestedDaily && dailyQuery.loading) return <PageSkeleton />;

  if (phase === "intro") {
    return (
      <div className="page-stack quiz-page">
        <header className="page-head">
          <div>
            <span className="eyebrow">Practicar · {expert && mode !== "daily" ? "Modo experto" : "Modo estándar"}</span>
            <h1>{mode === "daily" ? "Reto diario" : expert ? "Quiz experto" : "Quiz de opción múltiple"}</h1>
            <p>{mode === "daily" ? "El mismo reto para todo el equipo. Una oportunidad al día." : expert ? "Solo presentación, cantidad y concentración a partir de la clave." : "Clave ↔ producto con presentación y cantidad. La forma estándar de memorizar."}</p>
          </div>
          <div className="page-actions">
            {!requestedDaily ? (
              <Segmented
                value={expert ? "experto" : "estandar"}
                ariaLabel="Nivel del quiz"
                onChange={(value) => {
                  setExpert(value === "experto");
                  setPhase("intro");
                }}
                options={[
                  { value: "estandar", label: "Estándar" },
                  { value: "experto", label: "Experto" },
                ]}
              />
            ) : null}
            <Link to="/estadisticas"><Button variant="ghost" icon={<Trophy size={17} />}>Mi progreso</Button></Link>
          </div>
        </header>

        <div className="quiz-intro-grid">
          <Card className={`quiz-intro-card ${mode === "daily" ? "is-daily" : ""} ${expert ? "is-expert" : ""}`}>
            {mode === "daily" ? (
              <>
                <span className="daily-badge"><Sparkles size={15} /> Reto diario</span>
                <h2>{daily?.completed ? "Ya completaste el reto de hoy" : "5 preguntas. Una sola oportunidad."}</h2>
                <p>
                  {daily?.completed
                    ? "Vuelve mañana para mantener tu racha. Puedes seguir practicando con el quiz normal."
                    : "Acierta lo más posible, suma XP extra y mantén tu racha. Las preguntas son iguales para todo el equipo durante el día."}
                </p>
                {daily?.completed && daily.result ? (
                  <div className="daily-result-mini">
                    <Ring value={daily.result.percent} size={110} label={`${daily.result.percent}%`} sublabel="aciertos" />
                    <div>
                      <strong>{daily.result.score} de {daily.result.total}</strong>
                      <span>+{daily.result.xp} XP</span>
                      <small>La siguiente oportunidad llega mañana.</small>
                    </div>
                  </div>
                ) : null}
                <div className="quiz-facts">
                  <span><Target size={16} /> 5 preguntas</span>
                  <span><Sparkles size={16} /> Hasta +85 XP</span>
                  <span><CalendarCheck2 size={16} /> Una vez al día</span>
                </div>
                <div className="quiz-intro-actions">
                  {daily?.completed ? (
                    <>
                      <Button variant="secondary" onClick={() => setMode("quiz")} icon={<Zap size={17} />}>Ir al quiz normal</Button>
                      <Button variant="ghost" onClick={reset} icon={<RotateCcw size={16} />}>Actualizar estado</Button>
                    </>
                  ) : (
                    <Button size="lg" loading={starting} onClick={() => void start("daily")} icon={<ArrowRight size={18} />}>
                      Comenzar reto diario
                    </Button>
                  )}
                </div>
              </>
            ) : (
              <>
                <span className="eyebrow">{expert ? "Sesión experta · 10 preguntas" : "Sesión estándar · 10 preguntas"}</span>
                <h2>{expert ? "La clave manda. Afina el detalle." : "Producto y clave, en ambos sentidos."}</h2>
                <p>
                  {expert
                    ? "El modo experto oculta el producto: debes reconocer la presentación, la cantidad o la concentración a partir de la clave. Es más exigente y no reemplaza el estándar."
                    : "Las preguntas estándar muestran el producto completo con su presentación y cantidad, o la clave para que recuerdes el producto completo. Sin ambigüedades."}
                </p>
                <div className="quiz-facts">
                  <span><Target size={16} /> 10 preguntas</span>
                  <span><Brain size={16} /> {expert ? "Presentación y concentración" : "Clave ↔ producto"}</span>
                  <span><Sparkles size={16} /> +20 XP por buena racha</span>
                </div>
                <div className="quiz-intro-actions">
                  <Button size="lg" loading={starting} onClick={() => void start("quiz")} icon={<ArrowRight size={18} />}>
                    Comenzar {expert ? "quiz experto" : "quiz"}
                  </Button>
                  <Link to="/quiz?mode=daily" onClick={() => setMode("daily")}>
                    <Button variant="secondary" icon={<CalendarCheck2 size={17} />}>Hacer el reto diario</Button>
                  </Link>
                </div>
              </>
            )}
            {error ? <div className="form-error">{error}</div> : null}
          </Card>

          <aside className="quiz-side">
            <Card className="quiz-side-card">
              <span className="stat-icon tone-blue"><Brain size={20} /></span>
              <h3>Preguntas que enseñan</h3>
              <p>{expert ? "Cada respuesta te devuelve la ficha completa para que asocies la clave con todos sus datos." : "Aciertos y errores se explican con la clave, el producto, la concentración y la presentación juntos."}</p>
            </Card>
            <Card className="quiz-side-card">
              <span className="stat-icon tone-green"><Target size={20} /></span>
              <h3>Sin ambigüedades</h3>
              <p>{expert ? "La clave identifica un producto único; las opciones no mezclan presentaciones equivalentes." : "El producto siempre incluye presentación y cantidad; así no se confunden presentaciones del mismo medicamento."}</p>
            </Card>
            <Card className="quiz-side-card tip">
              <CircleHelp size={18} />
              <p>Atajos: <kbd>1–4</kbd> para responder y <kbd>Enter</kbd> para continuar.</p>
            </Card>
          </aside>
        </div>
      </div>
    );
  }

  if (phase === "loading") {
    return <Card className="quiz-loading"><Skeleton height={400} /><Skeleton height={60} /></Card>;
  }

  if (phase === "result" && result) {
    return <QuizResultView result={result} expert={expert} nextDay={daily?.nextDay} onRepeat={reset} onHome={() => navigate("/")} />;
  }

  if (!session) {
    return <ErrorState message="El quiz no está disponible." onRetry={reset} />;
  }

  const question = session.questions[current];
  const progress = ((current + (feedback ? 1 : 0)) / session.total) * 100;
  const correctSoFar = answers.filter((a) => a.correct).length;

  return (
    <div className="quiz-active">
      <div className="quiz-active-top">
        <button type="button" className="text-button" onClick={() => setExitOpen(true)}><X size={16} /> Salir</button>
        <div className="quiz-progress-wrap">
          <div className="quiz-progress-meta">
            <span>{session.mode === "daily" ? "Reto diario" : session.expert ? "Quiz experto" : "Quiz"}</span>
            <strong>{current + 1} / {session.total}</strong>
          </div>
          <ProgressBar value={progress} height={8} tone={session.mode === "daily" ? "green" : "blue"} />
        </div>
        <div className="quiz-score-chip"><Check size={15} /> {correctSoFar} correctas</div>
      </div>

      <div className="quiz-question-layout">
        <Card className="question-card">
          <div className="question-eyebrow">
            <span>{question.eyebrow}</span>
            <span className="question-number">Pregunta {current + 1}</span>
          </div>
          <h2 className="question-prompt">{question.prompt}</h2>
          <QuestionContext question={question} />
          <div className={`answer-grid ${question.options.some((option) => option.length > 52) ? "answer-grid-long" : ""}`}>
            {question.options.map((option, index) => {
              const isSelected = feedback?.selected === index;
              const isCorrect = feedback?.correctIndex === index;
              let className = "answer-option";
              if (feedback) {
                className += " is-locked";
                if (isCorrect) className += " is-correct";
                else if (isSelected) className += " is-wrong";
                else className += " is-dimmed";
              }
              return (
                <button
                  key={`${question.idx}-${option}`}
                  type="button"
                  className={className}
                  onClick={() => void answer(index)}
                  disabled={Boolean(feedback) || submitting}
                >
                  <span className="answer-letter">{OPTION_LETTERS[index]}</span>
                  <span className="answer-text">{option}</span>
                  {feedback && isCorrect ? <Check size={19} className="answer-check" /> : null}
                  {feedback && isSelected && !isCorrect ? <X size={19} className="answer-check" /> : null}
                </button>
              );
            })}
          </div>

          {feedback ? (
            <div className={`answer-feedback ${feedback.correct ? "is-correct" : "is-wrong"}`}>
              <div className="feedback-head">
                <span className="feedback-icon">{feedback.correct ? <Check size={19} /> : <X size={19} />}</span>
                <div>
                  <strong>{feedback.correct ? "¡Correcto!" : "Casi. Esta es la respuesta correcta."}</strong>
                  <span className="feedback-xp">+{feedback.xpGained} XP</span>
                </div>
              </div>
              <p className="feedback-explanation">{feedback.explanation}</p>
              {feedback.medication ? (
                <div className="feedback-ficha">
                  <KeyBadge>{feedback.medication.clave}</KeyBadge>
                  <span><strong>{feedback.medication.nombre}</strong><small>{feedback.medication.concentracion || "Concentración no indicada"} · {feedback.medication.presentacion || "Presentación por completar"}{feedback.medication.cantidad ? ` · ${feedback.medication.cantidad}` : ""}</small></span>
                </div>
              ) : null}
              <Button onClick={() => void next()} loading={submitting} icon={<ArrowRight size={17} />} className="feedback-next">
                {current + 1 < session.total ? "Siguiente pregunta" : "Ver resultados"}
              </Button>
            </div>
          ) : (
            <p className="quiz-keyboard-hint"><kbd>1</kbd>–<kbd>4</kbd> para responder</p>
          )}
        </Card>

        <aside className="quiz-rail">
          <Card className="quiz-rail-card">
            <span className="eyebrow">En esta sesión</span>
            <div className="rail-stats">
              <div><strong>{answers.length}</strong><span>respondidas</span></div>
              <div><strong>{correctSoFar}</strong><span>correctas</span></div>
              <div><strong>{result ? result.xp : answers.reduce((sum, a) => sum + a.xpGained, 0)}</strong><span>XP</span></div>
            </div>
          </Card>
          <Card className="quiz-rail-card rail-tip">
            <CircleHelp size={18} />
            <p>Lee la clave completa: los ceros iniciales forman parte de ella.</p>
          </Card>
          {session.mode === "daily" ? (
            <Card className="quiz-rail-card rail-daily">
              <Sparkles size={18} />
              <strong>Reto de hoy</strong>
              <p>Completarlo mantiene tu racha y cuenta para el desafío semanal.</p>
            </Card>
          ) : null}
        </aside>
      </div>

      <ConfirmDialog
        open={exitOpen}
        title="¿Salir del quiz?"
        message={session.mode === "daily" ? "Si sales, el reto de hoy quedará abierto y podrás retomarlo mientras no lo completes." : "Las preguntas respondidas ya quedaron registradas, pero el quiz no se marcará como completado."}
        confirmLabel="Salir"
        cancelLabel="Seguir"
        onCancel={() => setExitOpen(false)}
        onConfirm={() => { setExitOpen(false); reset(); }}
      />
    </div>
  );
}

function QuestionContext({ question }: { question: PublicQuestion }) {
  if (question.contextKind === "clave") {
    return (
      <div className="question-context context-key">
        <span className="context-label">Clave</span>
        <KeyBadge size="lg">{question.context}</KeyBadge>
      </div>
    );
  }
  return (
    <div className={`question-context ${question.contextKind === "ficha" ? "context-ficha" : ""}`}>
      <span className="context-label">Producto</span>
      <p>{question.context}</p>
    </div>
  );
}

function QuizResultView({ result, expert, nextDay, onRepeat, onHome }: { result: QuizResult; expert: boolean; nextDay?: string; onRepeat: () => void; onHome: () => void }) {
  const wrong = result.review.filter((q) => !q.isCorrect);
  const title = result.percent >= 90 ? "Dominio de nivel experto" : result.percent >= 70 ? "Buen trabajo, sigue puliendo" : "Estas claves necesitan otra vuelta";
  return (
    <div className="page-stack quiz-result-page">
      <Card className="result-hero">
        <div className="result-ring-wrap">
          <Ring value={result.percent} size={170} stroke={12} label={`${result.percent}%`} sublabel="de aciertos" tone={result.percent >= 70 ? "green" : "amber"} />
        </div>
        <div className="result-copy">
          <span className="eyebrow">{result.mode === "daily" ? "Reto diario completado" : expert ? "Quiz experto completado" : "Quiz completado"}</span>
          <h1>{title}</h1>
          <p>{result.score} de {result.total} respuestas correctas. {result.mode === "daily" ? "Tu resultado ya cuenta para el reto semanal." : "Revisa abajo las respuestas para reforzar lo que falló."}</p>
          <div className="result-stats">
            <div><strong>{result.score}</strong><span>correctas</span></div>
            <div><strong>{result.total - result.score}</strong><span>por repasar</span></div>
            <div><strong>+{result.xp}</strong><span>XP</span></div>
          </div>
          {result.newBadges.length ? (
            <div className="result-badges">
              {result.newBadges.map((badge) => <BadgeMedallion key={badge.id} badge={badge} size={40} />)}
              <span>{result.newBadges.map((b) => b.title).join(" · ")}</span>
            </div>
          ) : null}
          {result.mode === "daily" && nextDay ? (
            <div className="result-next-daily"><CalendarCheck2 size={17} /> El siguiente reto diario estará disponible en {todayCountdown(nextDay)}.</div>
          ) : null}
          <div className="result-actions">
            {result.mode === "daily" ? (
              <>
                <Link to="/estudiar?source=weak"><Button icon={<Brain size={17} />}>Repasar mis errores</Button></Link>
                <Button variant="secondary" onClick={onHome} icon={<ArrowLeft size={17} />}>Ir al inicio</Button>
              </>
            ) : (
              <>
                <Button onClick={onRepeat} icon={<RotateCcw size={17} />}>Hacer otro quiz</Button>
                <Link to="/estudiar?source=weak"><Button variant="secondary" icon={<Brain size={17} />}>Repasar errores</Button></Link>
                <Button variant="ghost" onClick={onHome}>Inicio</Button>
              </>
            )}
          </div>
        </div>
      </Card>

      {wrong.length ? (
        <Card className="result-review">
          <div className="review-head">
            <div>
              <h2>Para reforzar</h2>
              <p>Estas son las preguntas que necesitan otra pasada.</p>
            </div>
            <Pill tone="amber">{wrong.length} por repasar</Pill>
          </div>
          <div className="review-list">
            {wrong.map((q) => (
              <div className="review-item" key={q.idx}>
                <span className="review-num">{q.idx + 1}</span>
                <div className="review-copy">
                  <span className="review-eyebrow">{q.eyebrow}</span>
                  <strong>{q.prompt}</strong>
                  <span className="review-context">{q.contextKind === "clave" ? `Clave ${q.context}` : q.context}</span>
                  <div className="review-answers">
                    <span className="wrong"><X size={13} /> Tu respuesta: {q.selected !== null ? q.options[q.selected] : "Sin responder"}</span>
                    <span className="right"><Check size={13} /> Correcta: {q.options[q.correctIndex]}</span>
                  </div>
                </div>
                {q.medication ? (
                  <Link to={`/catalogo?q=${encodeURIComponent(q.medication.clave)}`} className="review-link" aria-label="Ver en catálogo">
                    <ChevronRight size={17} />
                  </Link>
                ) : null}
              </div>
            ))}
          </div>
        </Card>
      ) : (
        <Card className="result-perfect">
          <span className="stat-icon tone-green"><Trophy size={22} /></span>
          <div><h3>Sesión impecable</h3><p>No hay errores que repasar. Sube la dificultad con el contrarreloj o vuelve mañana.</p></div>
        </Card>
      )}
    </div>
  );
}

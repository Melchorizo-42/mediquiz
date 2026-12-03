import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Flame,
  RotateCcw,
  Sparkles,
  Timer,
  Trophy,
  X,
  Zap,
} from "lucide-react";
import { api, ApiError } from "../lib/api";
import { useApiQuery } from "../lib/useApiQuery";
import { useSound } from "../lib/SoundContext";
import { useToast } from "../lib/ToastContext";
import type { AnswerResponse, PublicQuestion, QuizResult, QuizStart, Stats } from "../lib/types";
import { Button, Card, KeyBadge, PageSkeleton, Pill, ProgressBar, Ring, Skeleton } from "../components/ui";

type Phase = "intro" | "loading" | "active" | "result";
const LETTERS = ["A", "B", "C", "D"];

export function TimeAttackPage() {
  const navigate = useNavigate();
  const { play } = useSound();
  const toast = useToast();
  const [phase, setPhase] = useState<Phase>("intro");
  const [session, setSession] = useState<QuizStart | null>(null);
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [correctIndex, setCorrectIndex] = useState<number | null>(null);
  const [xp, setXp] = useState(0);
  const [remaining, setRemaining] = useState(60);
  const [result, setResult] = useState<QuizResult | null>(null);
  const [starting, setStarting] = useState(false);
  const [answering, setAnswering] = useState(false);
  const deadline = useRef(0);
  const finishRequested = useRef(false);
  const timeUp = useRef(false);
  const advanceTimer = useRef<number | null>(null);
  const statsQuery = useApiQuery<Stats>(phase === "intro" ? "/api/stats" : null);

  const finish = async () => {
    if (!session || finishRequested.current) return;
    finishRequested.current = true;
    try {
      const data = await api.post<{ result: QuizResult }>("/api/quiz/finish", { sessionId: session.sessionId });
      setResult(data.result);
      setPhase("result");
      play("win");
    } catch (err) {
      toast.error("No se pudo cerrar la ronda", err instanceof ApiError ? err.message : "Intenta de nuevo.");
      finishRequested.current = false;
    }
  };

  useEffect(() => {
    if (phase !== "active" || !session) return;
    const tick = () => {
      const left = Math.max(0, (deadline.current - Date.now()) / 1000);
      setRemaining(Math.ceil(left));
      if (left <= 0) {
        if (advanceTimer.current) window.clearTimeout(advanceTimer.current);
        if (!timeUp.current) {
          timeUp.current = true;
          void finish();
        }
      }
    };
    const timer = window.setInterval(tick, 100);
    tick();
    return () => window.clearInterval(timer);
  }, [phase, session]);

  useEffect(() => () => {
    if (advanceTimer.current) window.clearTimeout(advanceTimer.current);
  }, []);

  const start = async () => {
    setStarting(true);
    try {
      const data = await api.post<QuizStart>("/api/quiz/start", { mode: "timeattack" });
      setSession(data);
      setIndex(0);
      setScore(0);
      setCombo(0);
      setBestCombo(0);
      setSelected(null);
      setCorrectIndex(null);
      setXp(0);
      setResult(null);
      setRemaining(data.seconds || 60);
      deadline.current = Date.now() + (data.seconds || 60) * 1000;
      finishRequested.current = false;
      timeUp.current = false;
      setPhase("active");
    } catch (err) {
      toast.error("No se pudo iniciar el contrarreloj", err instanceof ApiError ? err.message : "Intenta de nuevo.");
    } finally {
      setStarting(false);
    }
  };

  const answer = async (option: number) => {
    if (!session || answering || selected !== null) return;
    const question = session.questions[index];
    if (!question) return;
    setAnswering(true);
    setSelected(option);
    try {
      const data = await api.post<AnswerResponse>("/api/quiz/answer", {
        sessionId: session.sessionId,
        idx: question.idx,
        selected: option,
        responseMs: 0,
      });
      setCorrectIndex(data.correctIndex);
      setXp((v) => v + data.xpGained);
      if (data.correct) {
        setScore((v) => v + 1);
        setCombo((value) => {
          const nextValue = value + 1;
          setBestCombo((best) => Math.max(best, nextValue));
          return nextValue;
        });
        play("correct");
      } else {
        setCombo(0);
        play("wrong");
      }
      advanceTimer.current = window.setTimeout(() => {
        setSelected(null);
        setCorrectIndex(null);
        setAnswering(false);
        if (index + 1 >= session.total) {
          void finish();
        } else {
          setIndex((value) => value + 1);
        }
      }, 620);
    } catch (err) {
      setSelected(null);
      setAnswering(false);
      toast.error("No se pudo registrar la respuesta", err instanceof ApiError ? err.message : "Revisa tu conexión.");
    }
  };

  useEffect(() => {
    if (phase !== "active") return;
    const onKey = (event: KeyboardEvent) => {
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

  const reset = () => {
    setPhase("intro");
    setSession(null);
    setResult(null);
    setScore(0);
    setCombo(0);
    setSelected(null);
    setCorrectIndex(null);
    statsQuery.refresh();
  };

  if (phase === "intro") {
    return (
      <div className="page-stack timeattack-page">
        <Link to="/juegos" className="auth-back"><ArrowLeft size={16} /> Volver a juegos</Link>
        <div className="timeattack-intro">
          <div className="ta-copy">
            <span className="eyebrow">Juego · Contrarreloj</span>
            <h1>60 segundos.<br /><em>Todas las claves que puedas.</em></h1>
            <p>Responde preguntas encadenadas contra el reloj. Cada acierto suma, cada error corta tu combo. La velocidad no sirve si la clave no está bien.</p>
            <div className="ta-facts">
              <span><Timer size={17} /> 60 segundos</span>
              <span><Zap size={17} /> Combos de XP</span>
              <span><Trophy size={17} /> {statsQuery.data ? `Récord: ${statsQuery.data.metrics.bestTimeAttack} aciertos` : "Récord personal"}</span>
            </div>
            <Button size="lg" loading={starting} onClick={() => void start()} icon={<Timer size={19} />}>Empezar contrarreloj</Button>
            <p className="ta-note">Consejo: identifica la clave completa antes de elegir. Los ceros iniciales cuentan.</p>
          </div>
          <div className="ta-art" aria-hidden="true">
            <div className="ta-dial">
              <span className="ta-dial-value">60</span>
              <span className="ta-dial-label">segundos</span>
            </div>
            <div className="ta-card ta-card-one"><KeyBadge>0104</KeyBadge><span>PARACETAMOL</span></div>
            <div className="ta-card ta-card-two"><KeyBadge>3615</KeyBadge><span>SOLUCIÓN HARTMANN</span></div>
            <div className="ta-combo"><Flame size={16} /> combo ×4</div>
          </div>
        </div>
        <div className="ta-tips">
          <Card><span className="stat-icon tone-blue"><Zap size={19} /></span><div><strong>Aciertos encadenados</strong><p>Los combos multiplican la emoción, pero el XP se calcula por respuesta correcta.</p></div></Card>
          <Card><span className="stat-icon tone-green"><Check size={19} /></span><div><strong>Sin ambigüedad</strong><p>Las preguntas de medicamento incluyen concentración y presentación.</p></div></Card>
          <Card><span className="stat-icon tone-amber"><Trophy size={19} /></span><div><strong>Tu récord</strong><p>{statsQuery.data ? `Tu mejor marca es ${statsQuery.data.metrics.bestTimeAttack} aciertos.` : "Cada ronda guarda tu mejor marca."}</p></div></Card>
        </div>
      </div>
    );
  }

  if (phase === "loading") return <Card className="quiz-loading"><Skeleton height={420} /></Card>;

  if (phase === "result" && result) {
    return (
      <div className="page-stack ta-result">
        <Card className="result-hero ta-result-hero">
          <div className="result-ring-wrap">
            <Ring
              value={Math.min(100, (result.score / Math.max(1, result.review.filter((q) => q.selected !== null).length)) * 100)}
              size={170}
              stroke={12}
              label={`${result.score}`}
              sublabel="aciertos"
              tone="amber"
            />
          </div>
          <div className="result-copy">
            <span className="eyebrow">Tiempo terminado</span>
            <h1>{result.score >= 15 ? "Reflejos de experto" : result.score >= 8 ? "Buen ritmo de memoria" : "La velocidad llegará con la práctica"}</h1>
            <p>Respondiste {result.score} preguntas correctas. {result.bestTimeAttack ? `Tu récord personal es ${result.bestTimeAttack} aciertos.` : ""}</p>
            <div className="result-stats">
              <div><strong>{result.score}</strong><span>correctas</span></div>
              <div><strong>{bestCombo}</strong><span>mejor combo</span></div>
              <div><strong>+{result.xp}</strong><span>XP</span></div>
            </div>
            {result.newBadges.length ? <div className="result-badges">{result.newBadges.map((badge) => <Pill key={badge.id} tone="amber"><Sparkles size={13} /> {badge.title}</Pill>)}</div> : null}
            <div className="result-actions">
              <Button onClick={() => void start()} icon={<RotateCcw size={17} />}>Otra ronda</Button>
              <Link to="/estudiar?source=weak"><Button variant="secondary" icon={<ArrowRight size={17} />}>Repasar errores</Button></Link>
              <Button variant="ghost" onClick={() => navigate("/juegos")}>Volver a juegos</Button>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  if (!session) return <PageSkeleton />;
  const question = session.questions[index];
  if (!question) return <PageSkeleton />;
  const danger = remaining <= 10;

  return (
    <div className="ta-active">
      <div className="ta-top">
        <button type="button" className="text-button" onClick={() => void finish()}><X size={16} /> Terminar</button>
        <div className={`ta-timer ${danger ? "is-danger" : ""}`}>
          <Timer size={18} />
          <strong>{Math.max(0, remaining)}</strong>
          <span>s</span>
        </div>
        <div className="ta-top-stats">
          <span><Check size={15} /> {score}</span>
          <span className={combo > 1 ? "combo-hot" : ""}><Flame size={15} /> ×{combo}</span>
          <span><Sparkles size={15} /> {xp} XP</span>
        </div>
      </div>
      <div className="ta-timerbar"><ProgressBar value={(Math.max(0, remaining) / 60) * 100} tone={danger ? "rose" : "amber"} height={6} /></div>

      <Card className="ta-question-card">
        <div className="question-eyebrow">
          <span>{question.eyebrow}</span>
          <span className="question-number">Ronda {index + 1}</span>
        </div>
        <h2 className="question-prompt">{question.prompt}</h2>
        <TaContext question={question} />
        <div className={`answer-grid ${question.options.some((option) => option.length > 52) ? "answer-grid-long" : ""}`}>
          {question.options.map((option, optionIndex) => {
            const isSelected = selected === optionIndex;
            const isCorrect = correctIndex === optionIndex;
            let className = "answer-option";
            if (selected !== null) {
              className += " is-locked";
              if (isCorrect) className += " is-correct";
              else if (isSelected) className += " is-wrong";
              else className += " is-dimmed";
            }
            return (
              <button key={option} type="button" className={className} onClick={() => void answer(optionIndex)} disabled={selected !== null}>
                <span className="answer-letter">{LETTERS[optionIndex]}</span>
                <span className="answer-text">{option}</span>
                {isCorrect ? <Check size={19} className="answer-check" /> : null}
                {isSelected && !isCorrect ? <X size={19} className="answer-check" /> : null}
              </button>
            );
          })}
        </div>
      </Card>
      <div className="ta-foot"><span><Zap size={15} /> Responde rápido, pero con precisión.</span><span><kbd>1</kbd>–<kbd>4</kbd> para elegir</span></div>
    </div>
  );
}

function TaContext({ question }: { question: PublicQuestion }) {
  if (question.contextKind === "clave") {
    return <div className="question-context context-key"><span className="context-label">Clave</span><KeyBadge size="lg">{question.context}</KeyBadge></div>;
  }
  return <div className={`question-context ${question.contextKind === "ficha" ? "context-ficha" : ""}`}><span className="context-label">Producto</span><p>{question.context}</p></div>;
}

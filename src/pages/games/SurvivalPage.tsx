import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, Heart, HeartOff, ShieldAlert, Sparkles, X, Zap } from "lucide-react";
import { api, ApiError } from "../../lib/api";
import { useSound } from "../../lib/SoundContext";
import { useToast } from "../../lib/ToastContext";
import { useStudyTimer } from "../../lib/useStudyTimer";
import { completeGame } from "../../lib/gameApi";
import type { AnswerResponse, Badge, QuizResult, QuizStart } from "../../lib/types";
import { GameResult } from "../../components/GameResult";
import { Button, Card, ErrorState, KeyBadge, PageHeader, PageSkeleton, Pill, ProgressBar, Skeleton } from "../../components/ui";

const LIVES = 3;
const LETTERS = ["A", "B", "C", "D"];

export function SurvivalPage() {
  const navigate = useNavigate();
  const { play } = useSound();
  const toast = useToast();
  const [phase, setPhase] = useState<"intro" | "loading" | "active" | "result">("intro");
  const [session, setSession] = useState<QuizStart | null>(null);
  const [index, setIndex] = useState(0);
  const [lives, setLives] = useState(LIVES);
  const [score, setScore] = useState(0);
  const [answered, setAnswered] = useState(0);
  const [feedback, setFeedback] = useState<AnswerResponse | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [earnedXp, setEarnedXp] = useState(0);
  const [badges, setBadges] = useState<Badge[]>([]);
  const [result, setResult] = useState<{ best: number; bonus: number } | null>(null);
  const startedAt = useRef(Date.now());
  const finishingRef = useRef(false);
  const answeredRef = useRef(0);
  const scoreRef = useRef(0);
  useStudyTimer(phase === "active");

  const finish = async () => {
    if (!session || finishingRef.current) return;
    finishingRef.current = true;
    try {
      const finishData = await api.post<{ result: QuizResult }>("/api/quiz/finish", { sessionId: session.sessionId });
      const finalScore = finishData.result.score;
      const total = Math.max(1, answeredRef.current);
      const seconds = Math.round((Date.now() - startedAt.current) / 1000);
      const completion = await completeGame("supervivencia", finalScore, total, seconds);
      setBadges((old) => [...old, ...finishData.result.newBadges, ...completion.newBadges]);
      setEarnedXp(finishData.result.xp + completion.bonus);
      setResult({ best: completion.best, bonus: completion.bonus });
      setScore(finalScore);
      setPhase("result");
      play("win");
    } catch (err) {
      finishingRef.current = false;
      toast.error("No se pudo cerrar la partida", err instanceof ApiError ? err.message : "Intenta de nuevo.");
    }
  };

  const start = async () => {
    setPhase("loading");
    try {
      const data = await api.post<QuizStart>("/api/quiz/start", { mode: "survival" });
      setSession(data);
      setIndex(0);
      setLives(LIVES);
      setScore(0);
      setAnswered(0);
      answeredRef.current = 0;
      scoreRef.current = 0;
      setFeedback(null);
      setSelected(null);
      setEarnedXp(0);
      setBadges([]);
      setResult(null);
      finishingRef.current = false;
      startedAt.current = Date.now();
      setPhase("active");
    } catch (err) {
      setPhase("intro");
      toast.error("No se pudo iniciar supervivencia", err instanceof ApiError ? err.message : "Intenta de nuevo.");
    }
  };

  const answer = async (option: number) => {
    if (!session || feedback || submitting) return;
    const question = session.questions[index];
    if (!question) return;
    setSubmitting(true);
    try {
      const data = await api.post<AnswerResponse>("/api/quiz/answer", {
        sessionId: session.sessionId,
        idx: question.idx,
        selected: option,
        responseMs: 0,
      });
      setFeedback(data);
      setSelected(option);
      answeredRef.current += 1;
      setAnswered(answeredRef.current);
      if (data.correct) {
        scoreRef.current += 1;
        setScore(scoreRef.current);
        play("correct");
      } else {
        setLives((value) => Math.max(0, value - 1));
        play("wrong");
      }
      if (data.newBadges.length) setBadges((old) => [...old, ...data.newBadges]);
      const nextLives = data.correct ? lives : lives - 1;
      window.setTimeout(() => {
        if (!data.correct && nextLives <= 0) {
          void finish();
          return;
        }
        if (answeredRef.current >= session.total) {
          void finish();
          return;
        }
        setIndex((value) => value + 1);
        setFeedback(null);
        setSelected(null);
        setSubmitting(false);
      }, 750);
    } catch (err) {
      setSubmitting(false);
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

  if (phase === "loading") return <PageSkeleton />;
  if (phase === "result" && result) {
    return (
      <GameResult
        title="Modo supervivencia"
        score={score}
        total={Math.max(1, answered)}
        xp={earnedXp}
        best={result.best}
        newBadges={badges}
        onReplay={start}
        detail={`Sobreviviste ${answered} preguntas y acertaste ${score}. El juego termina con tres errores.`}
      />
    );
  }

  if (phase === "intro") {
    return (
      <div className="page-stack game-play-page">
        <Link to="/juegos" className="auth-back"><ArrowLeft size={16} /> Volver a juegos</Link>
        <PageHeader eyebrow="Juego · Supervivencia" title="Tres errores y termina" subtitle="Preguntas estándar de clave ↔ producto. Cada fallo cuesta una vida." actions={<Pill tone="rose"><Heart size={14} /> 3 vidas</Pill>} />
        <div className="game-intro-grid">
          <Card className="game-intro-card">
            <span className="game-intro-icon tone-rose"><ShieldAlert size={28} /></span>
            <h2>¿Cuánto aguantas?</h2>
            <p>Hasta 30 preguntas. Si fallas tres, la partida termina. Los aciertos suman XP y las respuestas quedan en tu repaso.</p>
            <div className="game-facts"><span>3 vidas</span><span>30 preguntas</span><span>Sin tiempo</span></div>
            <Button size="lg" onClick={() => void start()} icon={<ArrowRight size={18} />}>Comenzar supervivencia</Button>
          </Card>
          <Card className="game-preview-card survival-preview">
            <span className="eyebrow">Vidas</span>
            <div className="survival-hearts">{Array.from({ length: LIVES }).map((_, i) => <Heart key={i} size={32} fill="currentColor" />)}</div>
            <p>Cada respuesta incorrecta apaga un corazón. Los aciertos no recuperan vidas.</p>
            <span className="survival-tip"><HeartOff size={15} /> El tercer error cierra la ronda.</span>
          </Card>
        </div>
      </div>
    );
  }

  if (!session) return <ErrorState message="La partida no está disponible." onRetry={() => setPhase("intro")} />;
  const question = session.questions[index];
  if (!question) return <PageSkeleton />;
  return (
    <div className="page-stack game-play-page">
      <div className="game-topbar">
        <button type="button" className="text-button" onClick={() => void finish()}><X size={16} /> Terminar</button>
        <div className="game-progress">
          <span>Pregunta {index + 1} / {session.total}</span>
          <ProgressBar value={((index + (feedback ? 1 : 0)) / session.total) * 100} tone="rose" height={7} />
        </div>
        <div className="survival-hud">
          <span className="survival-lives">{Array.from({ length: LIVES }).map((_, i) => i < lives ? <Heart key={i} size={19} fill="currentColor" /> : <HeartOff key={i} size={19} />)}</span>
          <span className="game-xp-chip"><Sparkles size={14} /> {score} aciertos</span>
        </div>
      </div>
      <Card className="question-card survival-question">
        <div className="question-eyebrow"><span>{question.eyebrow}</span><span className="question-number">Supervivencia</span></div>
        <h2 className="question-prompt">{question.prompt}</h2>
        <div className={`question-context ${question.contextKind === "clave" ? "context-key" : "context-ficha"}`}>
          <span className="context-label">{question.contextKind === "clave" ? "Clave" : "Producto"}</span>
          {question.contextKind === "clave" ? <KeyBadge size="lg">{question.context}</KeyBadge> : <p>{question.context}</p>}
        </div>
        <div className={`answer-grid ${question.options.some((option) => option.length > 52) ? "answer-grid-long" : ""}`}>
          {question.options.map((option, optionIndex) => {
            const isSelected = selected === optionIndex;
            const isCorrect = feedback?.correctIndex === optionIndex;
            let className = "answer-option";
            if (feedback) {
              className += " is-locked";
              if (isCorrect) className += " is-correct";
              else if (isSelected) className += " is-wrong";
              else className += " is-dimmed";
            }
            return (
              <button key={option} type="button" className={className} onClick={() => void answer(optionIndex)} disabled={Boolean(feedback) || submitting}>
                <span className="answer-letter">{LETTERS[optionIndex]}</span>
                <span className="answer-text">{option}</span>
                {feedback && isCorrect ? <Check size={18} /> : null}
                {feedback && isSelected && !isCorrect ? <X size={18} /> : null}
              </button>
            );
          })}
        </div>
        {feedback ? (
          <div className={`answer-feedback ${feedback.correct ? "is-correct" : "is-wrong"}`}>
            <div className="feedback-head">
              <span className="feedback-icon">{feedback.correct ? <Check size={18} /> : <X size={18} />}</span>
              <div><strong>{feedback.correct ? "Acierto" : `Fallaste. Te quedan ${Math.max(0, lives)} vidas.`}</strong><span className="feedback-xp">+{feedback.xpGained} XP</span></div>
            </div>
            <p className="feedback-explanation">{feedback.explanation}</p>
          </div>
        ) : <p className="quiz-keyboard-hint"><Zap size={13} /> Responde rápido; cada error cuesta una vida.</p>}
      </Card>
    </div>
  );
}


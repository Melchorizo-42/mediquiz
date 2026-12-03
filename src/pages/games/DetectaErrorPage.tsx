import { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Search, Sparkles, TriangleAlert } from "lucide-react";
import { useApiQuery } from "../../lib/useApiQuery";
import { useSound } from "../../lib/SoundContext";
import { useToast } from "../../lib/ToastContext";
import { completeGame, productLabel, recordGameAttempt, sample } from "../../lib/gameApi";
import type { Badge, CatalogResponse, Medication } from "../../lib/types";
import { GameResult } from "../../components/GameResult";
import { Button, Card, ErrorState, PageHeader, PageSkeleton, Pill, ProgressBar } from "../../components/ui";

const ROUNDS = 5;

interface RoundCard {
  med: Medication;
  displayKey: string;
}

interface Round {
  cards: RoundCard[];
  targetId: number;
  correctKey: string;
  wrongKey: string;
}

export function DetectaErrorPage() {
  const catalog = useApiQuery<CatalogResponse>("/api/medications?pageSize=100");
  const { play } = useSound();
  const toast = useToast();
  const [phase, setPhase] = useState<"intro" | "active" | "result">("intro");
  const [rounds, setRounds] = useState<Round[]>([]);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [xp, setXp] = useState(0);
  const [badges, setBadges] = useState<Badge[]>([]);
  const [result, setResult] = useState<{ bonus: number; best: number } | null>(null);
  const [finishing, setFinishing] = useState(false);
  const startedAt = useRef(Date.now());
  const completedRef = useRef(false);

  const meds = useMemo(() => (catalog.data?.items ?? []).filter((med) => med.clave && med.nombre && med.presentacion), [catalog.data]);

  const makeRound = (): Round => {
    const cards = sample(meds, 4);
    const target = cards[Math.floor(Math.random() * cards.length)];
    const decoyPool = meds.filter((med) => !cards.some((card) => card.id === med.id) && med.clave !== target.clave);
    const decoy = decoyPool[Math.floor(Math.random() * decoyPool.length)];
    return {
      cards: cards.map((med) => ({
        med,
        displayKey: med.id === target.id ? decoy.clave : med.clave,
      })),
      targetId: target.id,
      correctKey: target.clave,
      wrongKey: decoy.clave,
    };
  };

  const start = () => {
    if (meds.length < 8) {
      toast.error("Catálogo insuficiente", "Necesitas al menos 8 medicamentos para este juego.");
      return;
    }
    setRounds(Array.from({ length: ROUNDS }, () => makeRound()));
    setIndex(0);
    setSelected(null);
    setScore(0);
    setXp(0);
    setBadges([]);
    setResult(null);
    completedRef.current = false;
    startedAt.current = Date.now();
    setPhase("active");
  };

  const current = rounds[index];

  const finish = async (finalScore: number) => {
    if (completedRef.current) return;
    completedRef.current = true;
    setFinishing(true);
    try {
      const seconds = Math.round((Date.now() - startedAt.current) / 1000);
      const completion = await completeGame("detecta", finalScore, ROUNDS, seconds);
      setBadges((old) => [...old, ...completion.newBadges]);
      setResult({ bonus: completion.bonus, best: completion.best });
      setPhase("result");
      play("win");
    } catch {
      toast.error("No se pudo guardar la partida");
      completedRef.current = false;
    } finally {
      setFinishing(false);
    }
  };

  const choose = async (round: Round, medId: number) => {
    if (selected !== null) return;
    setSelected(medId);
    const correct = medId === round.targetId;
    try {
      const attempt = await recordGameAttempt("detecta", round.targetId, correct);
      setXp((value) => value + attempt.xp);
      if (attempt.newBadges.length) setBadges((old) => [...old, ...attempt.newBadges]);
    } catch {
      // Continúa.
    }
    if (correct) {
      setScore((value) => value + 1);
      play("correct");
    } else {
      play("wrong");
    }
  };

  const next = () => {
    if (!current) return;
    const correct = selected === current.targetId;
    const newScore = score;
    if (index + 1 >= rounds.length) {
      void finish(newScore);
      return;
    }
    setIndex((value) => value + 1);
    setSelected(null);
  };

  if (catalog.loading) return <PageSkeleton />;
  if (catalog.error) return <ErrorState message={catalog.error} onRetry={catalog.refresh} />;

  if (phase === "result" && result) {
    return (
      <GameResult
        title="Detecta el error"
        score={score}
        total={ROUNDS}
        xp={xp + result.bonus}
        best={result.best}
        newBadges={badges}
        onReplay={start}
        detail={`Identificaste ${score} de ${ROUNDS} claves incorrectas. Revisa tus errores en el catálogo y vuelve a intentarlo.`}
      />
    );
  }

  if (phase === "intro") {
    return (
      <div className="page-stack game-play-page">
        <Link to="/juegos" className="auth-back"><ArrowLeft size={16} /> Volver a juegos</Link>
        <PageHeader eyebrow="Juego · Detecta el error" title="Una clave no pertenece a su producto" subtitle="En cada ronda hay cuatro productos; exactamente una clave está mal asignada. Encuéntrala." actions={<Pill tone="amber"><Search size={14} /> 5 rondas</Pill>} />
        <div className="game-intro-grid">
          <Card className="game-intro-card">
            <span className="game-intro-icon tone-amber"><Search size={28} /></span>
            <h2>Ojo con la clave</h2>
            <p>Lee el producto, su concentración y su presentación. Solo una de las cuatro claves pertenece a otro medicamento.</p>
            <div className="game-facts"><span>5 rondas</span><span>4 productos</span><span>+8 XP por acierto</span></div>
            <Button size="lg" onClick={start} icon={<ArrowRight size={18} />}>Comenzar</Button>
          </Card>
          <Card className="game-preview-card">
            <span className="eyebrow">Ejemplo</span>
            <div className="detect-demo">
              <div><strong>0104</strong><span>PARACETAMOL · 500 mg · Tabletas</span></div>
              <div><strong>3610</strong><span>CLORURO DE SODIO · 0.9% · Solución</span></div>
              <div className="is-wrong"><strong>1207</strong><span>IBUPROFENO · 400 mg · Tabletas</span></div>
              <div><strong>5165</strong><span>METFORMINA · 850 mg · Tabletas</span></div>
            </div>
            <p>La tercera clave no corresponde a ibuprofeno; el juego te mostrará la corrección.</p>
          </Card>
        </div>
      </div>
    );
  }

  if (!current) return <PageSkeleton />;
  const answered = selected !== null;
  return (
    <div className="page-stack game-play-page">
      <div className="game-topbar">
        <Link to="/juegos" className="text-button"><ArrowLeft size={16} /> Juegos</Link>
        <div className="game-progress">
          <span>Ronda {index + 1} de {ROUNDS}</span>
          <ProgressBar value={((index + (answered ? 1 : 0)) / ROUNDS) * 100} tone="amber" height={7} />
        </div>
        <span className="game-xp-chip"><Sparkles size={14} /> {xp} XP</span>
      </div>

      <Card className="detect-card">
        <div className="question-eyebrow"><span>Detecta el error</span><span className="question-number">Ronda {index + 1}</span></div>
        <h2 className="question-prompt">¿Cuál clave está asociada al producto equivocado?</h2>
        <div className="detect-grid">
          {current.cards.map((card) => {
            const isTarget = card.med.id === current.targetId;
            const isSelected = selected === card.med.id;
            let className = "detect-option";
            if (answered) {
              className += " is-locked";
              if (isTarget) className += " is-correct";
              else if (isSelected) className += " is-wrong";
              else className += " is-dimmed";
            }
            return (
              <button type="button" key={card.med.id} className={className} onClick={() => void choose(current, card.med.id)} disabled={answered}>
                <span className="detect-key">{card.displayKey}</span>
                <span className="detect-product">{productLabel(card.med)}</span>
                {answered && isTarget ? <TriangleAlert size={18} /> : null}
              </button>
            );
          })}
        </div>
        {answered ? (
          <div className={`detect-feedback ${selected === current.targetId ? "is-correct" : "is-wrong"}`}>
            <div>
              <strong>{selected === current.targetId ? "¡Encontraste el error!" : "No era esa clave."}</strong>
              <p>
                La clave <strong>{current.wrongKey}</strong> no corresponde a {current.cards.find((card) => card.med.id === current.targetId)?.med.nombre}. Su clave correcta es <strong>{current.correctKey}</strong>.
              </p>
            </div>
            <Button onClick={next} loading={finishing} icon={<ArrowRight size={17} />}>
              {index + 1 >= ROUNDS ? "Ver resultado" : "Siguiente ronda"}
            </Button>
          </div>
        ) : <p className="quiz-keyboard-hint">Elige una de las cuatro tarjetas.</p>}
      </Card>
    </div>
  );
}


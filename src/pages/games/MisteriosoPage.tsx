import { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Eye, Lightbulb, Sparkles } from "lucide-react";
import { useApiQuery } from "../../lib/useApiQuery";
import { useSound } from "../../lib/SoundContext";
import { useToast } from "../../lib/ToastContext";
import { completeGame, productLabel, recordGameAttempt, sample } from "../../lib/gameApi";
import type { Badge, CatalogResponse, Medication } from "../../lib/types";
import { GameResult } from "../../components/GameResult";
import { Button, Card, ErrorState, PageHeader, PageSkeleton, Pill, ProgressBar } from "../../components/ui";

const ROUNDS = 5;
const MAX_CLUES = 5;

interface Round {
  target: Medication;
  options: string[];
  clues: string[];
}

export function MisteriosoPage() {
  const catalog = useApiQuery<CatalogResponse>("/api/medications?pageSize=100");
  const { play } = useSound();
  const toast = useToast();
  const [phase, setPhase] = useState<"intro" | "active" | "result">("intro");
  const [rounds, setRounds] = useState<Round[]>([]);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [xp, setXp] = useState(0);
  const [badges, setBadges] = useState<Badge[]>([]);
  const [result, setResult] = useState<{ bonus: number; best: number } | null>(null);
  const [finishing, setFinishing] = useState(false);
  const startedAt = useRef(Date.now());
  const completedRef = useRef(false);

  const meds = useMemo(
    () => (catalog.data?.items ?? []).filter((med) => med.clave && med.nombre && med.presentacion && med.concentracion && !med.concentracion.startsWith("No aplica")),
    [catalog.data],
  );
  const uniqueNames = useMemo(() => {
    const counts = new Map<string, number>();
    for (const med of meds) counts.set(med.nombre, (counts.get(med.nombre) ?? 0) + 1);
    return meds.filter((med) => counts.get(med.nombre) === 1);
  }, [meds]);

  const makeRound = (): Round | null => {
    const pool = uniqueNames.filter((med) => med.presentacion && med.cantidad);
    if (pool.length < 4) return null;
    const target = pool[Math.floor(Math.random() * pool.length)];
    const otherNames = Array.from(new Set(uniqueNames.filter((med) => med.nombre !== target.nombre).map((med) => med.nombre)));
    const distractors = sample(otherNames, 3);
    const options = sample([target.nombre, ...distractors], 4);
    const initial = target.nombre.slice(0, 1);
    const clues = [
      `Es un producto con presentación ${target.presentacion}${target.cantidad ? ` y cantidad ${target.cantidad}` : ""}.`,
      `Su concentración es ${target.concentracion}.`,
      `Su clave empieza con ${target.clave.slice(0, 2)} y tiene ${target.clave.length} caracteres.`,
      `Su nombre empieza con la letra “${initial}”.`,
      `Su clave completa es ${target.clave}.`,
    ];
    return { target, options, clues };
  };

  const start = () => {
    if (uniqueNames.length < 4) {
      toast.error("Catálogo insuficiente", "Necesitas más medicamentos con concentración para este juego.");
      return;
    }
    const nextRounds = Array.from({ length: ROUNDS }, () => makeRound()).filter((round): round is Round => Boolean(round));
    setRounds(nextRounds);
    setIndex(0);
    setRevealed(1);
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
      const completion = await completeGame("misterioso", finalScore, rounds.length || ROUNDS, seconds);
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

  const choose = async (round: Round, name: string) => {
    if (selected !== null) return;
    setSelected(name);
    const correct = name === round.target.nombre;
    try {
      const attempt = await recordGameAttempt("misterioso", round.target.id, correct);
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
    if (index + 1 >= rounds.length) {
      void finish(score);
      return;
    }
    setIndex((value) => value + 1);
    setRevealed(1);
    setSelected(null);
  };

  if (catalog.loading) return <PageSkeleton />;
  if (catalog.error) return <ErrorState message={catalog.error} onRetry={catalog.refresh} />;

  if (phase === "result" && result) {
    return (
      <GameResult
        title="Medicamento misterioso"
        score={score}
        total={rounds.length || ROUNDS}
        xp={xp + result.bonus}
        best={result.best}
        newBadges={badges}
        onReplay={start}
        detail={`Descubriste ${score} de ${rounds.length} medicamentos. Cuantas menos pistas uses, más mérito tiene.`}
      />
    );
  }

  if (phase === "intro") {
    return (
      <div className="page-stack game-play-page">
        <Link to="/juegos" className="auth-back"><ArrowLeft size={16} /> Volver a juegos</Link>
        <PageHeader eyebrow="Juego · Medicamento misterioso" title="Descubre el medicamento" subtitle="Lee las pistas, pide solo las que necesites y elige entre cuatro opciones." actions={<Pill tone="green"><Lightbulb size={14} /> 5 rondas</Pill>} />
        <div className="game-intro-grid">
          <Card className="game-intro-card">
            <span className="game-intro-icon tone-green"><Lightbulb size={28} /></span>
            <h2>Una pista a la vez</h2>
            <p>Empiezas con la presentación. Puedes revelar concentración, clave parcial y letra inicial. Cuantas menos pistas, más rápido avanzas.</p>
            <div className="game-facts"><span>5 rondas</span><span>4 opciones</span><span>Hasta 5 pistas</span></div>
            <Button size="lg" onClick={start} icon={<ArrowRight size={18} />}>Comenzar</Button>
          </Card>
          <Card className="game-preview-card">
            <span className="eyebrow">Así se ve una ronda</span>
            <div className="mystery-demo">
              <span><Eye size={15} /> Pista 1</span>
              <strong>Presentación: Solución inyectable · 250 ml</strong>
              <span><Eye size={15} /> Pista 2</span>
              <strong>Concentración: 0.9%</strong>
              <div className="mystery-options"><span>CLORURO DE SODIO</span><span>AGUA</span><span>GLUCOSA</span><span>HARTMANN</span></div>
            </div>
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
          <span>Ronda {index + 1} de {rounds.length}</span>
          <ProgressBar value={((index + (answered ? 1 : 0)) / rounds.length) * 100} tone="green" height={7} />
        </div>
        <span className="game-xp-chip"><Sparkles size={14} /> {xp} XP</span>
      </div>
      <Card className="mystery-card">
        <span className="daily-badge"><Lightbulb size={14} /> Medicamento misterioso</span>
        <h2>¿Qué medicamento es?</h2>
        <div className="mystery-clues">
          {current.clues.slice(0, revealed).map((clue, i) => (
            <div className="mystery-clue" key={i}>
              <span>{i + 1}</span>
              <p>{clue}</p>
            </div>
          ))}
          {revealed < MAX_CLUES && !answered ? (
            <button type="button" className="mystery-more" onClick={() => setRevealed((value) => value + 1)}>
              <Eye size={15} /> Pedir otra pista ({MAX_CLUES - revealed} restantes)
            </button>
          ) : null}
        </div>
        <div className="mystery-options">
          {current.options.map((name) => {
            const isCorrect = name === current.target.nombre;
            const isSelected = selected === name;
            let className = "mystery-option";
            if (answered) {
              className += " is-locked";
              if (isCorrect) className += " is-correct";
              else if (isSelected) className += " is-wrong";
            }
            return (
              <button type="button" key={name} className={className} onClick={() => void choose(current, name)} disabled={answered}>
                {name}
              </button>
            );
          })}
        </div>
        {answered ? (
          <div className={`detect-feedback ${selected === current.target.nombre ? "is-correct" : "is-wrong"}`}>
            <div>
              <strong>{selected === current.target.nombre ? "¡Correcto!" : `Era ${current.target.nombre}.`}</strong>
              <p>{productLabel(current.target)}</p>
            </div>
            <Button onClick={next} loading={finishing} icon={<ArrowRight size={17} />}>
              {index + 1 >= rounds.length ? "Ver resultado" : "Siguiente"}
            </Button>
          </div>
        ) : <p className="quiz-keyboard-hint">Puedes responder con la primera pista o pedir más.</p>}
      </Card>
    </div>
  );
}


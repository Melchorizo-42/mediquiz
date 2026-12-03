import { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Grid2X2, RotateCcw, Sparkles } from "lucide-react";
import { useApiQuery } from "../../lib/useApiQuery";
import { useSound } from "../../lib/SoundContext";
import { useToast } from "../../lib/ToastContext";
import { useStudyTimer } from "../../lib/useStudyTimer";
import { completeGame, productLabel, recordGameAttempt, sample } from "../../lib/gameApi";
import type { Badge, CatalogResponse, Medication } from "../../lib/types";
import { GameResult } from "../../components/GameResult";
import { Button, Card, ErrorState, PageHeader, PageSkeleton, Pill, ProgressBar } from "../../components/ui";

interface MemoryCard {
  id: string;
  medId: number;
  kind: "clave" | "producto";
  text: string;
  matched: boolean;
}

const PAIRS = 6;

export function MemoramaPage() {
  const catalog = useApiQuery<CatalogResponse>("/api/medications?pageSize=100");
  const { play } = useSound();
  const toast = useToast();
  const [phase, setPhase] = useState<"intro" | "active" | "result">("intro");
  const [cards, setCards] = useState<MemoryCard[]>([]);
  const [flipped, setFlipped] = useState<string[]>([]);
  const [locked, setLocked] = useState(false);
  const [matchedPairs, setMatchedPairs] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [earnedXp, setEarnedXp] = useState(0);
  const [badges, setBadges] = useState<Badge[]>([]);
  const [result, setResult] = useState<{ bonus: number; best: number } | null>(null);
  const [finishing, setFinishing] = useState(false);
  const startedAt = useRef(Date.now());
  const completedRef = useRef(false);
  useStudyTimer(phase === "active");

  const meds = useMemo(
    () => (catalog.data?.items ?? []).filter((med) => med.clave && med.nombre && med.presentacion),
    [catalog.data],
  );
  const preview = meds.slice(0, 4);

  const start = () => {
    if (meds.length < PAIRS) {
      toast.error("Catálogo insuficiente", "Necesitas al menos 6 medicamentos con presentación.");
      return;
    }
    const selected = sample(meds, PAIRS);
    const nextCards: MemoryCard[] = [];
    for (const med of selected) {
      nextCards.push({ id: `${med.id}-clave`, medId: med.id, kind: "clave", text: med.clave, matched: false });
      nextCards.push({ id: `${med.id}-producto`, medId: med.id, kind: "producto", text: productLabel(med), matched: false });
    }
    setCards(sample(nextCards, nextCards.length));
    setFlipped([]);
    setLocked(false);
    setMatchedPairs(0);
    setAttempts(0);
    setEarnedXp(0);
    setBadges([]);
    setResult(null);
    completedRef.current = false;
    startedAt.current = Date.now();
    setPhase("active");
  };

  const finish = async () => {
    if (completedRef.current) return;
    completedRef.current = true;
    setFinishing(true);
    try {
      const seconds = Math.round((Date.now() - startedAt.current) / 1000);
      const completion = await completeGame("memorama", PAIRS, PAIRS, seconds);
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

  const flip = async (card: MemoryCard) => {
    if (locked || card.matched || flipped.includes(card.id) || flipped.length >= 2) return;
    play("flip");
    const nextFlipped = [...flipped, card.id];
    setFlipped(nextFlipped);
    if (nextFlipped.length < 2) return;
    setAttempts((value) => value + 1);
    setLocked(true);
    const first = cards.find((item) => item.id === nextFlipped[0]);
    const second = cards.find((item) => item.id === nextFlipped[1]);
    if (!first || !second) return;
    if (first.medId === second.medId && first.kind !== second.kind) {
      try {
        const attempt = await recordGameAttempt("memorama", first.medId, true);
        setEarnedXp((value) => value + attempt.xp);
        if (attempt.newBadges.length) setBadges((old) => [...old, ...attempt.newBadges]);
      } catch {
        // El juego continúa aunque falle el registro.
      }
      const matched = cards.map((item) => (item.medId === first.medId ? { ...item, matched: true } : item));
      setCards(matched);
      setMatchedPairs((value) => value + 1);
      setFlipped([]);
      setLocked(false);
      play("correct");
      if (matchedPairs + 1 === PAIRS) void finish();
    } else {
      play("wrong");
      window.setTimeout(() => {
        setFlipped([]);
        setLocked(false);
      }, 780);
    }
  };

  if (catalog.loading) return <PageSkeleton />;
  if (catalog.error) return <ErrorState message={catalog.error} onRetry={catalog.refresh} />;

  if (phase === "result" && result) {
    return (
      <GameResult
        title="Memorama completado"
        score={PAIRS}
        total={PAIRS}
        xp={earnedXp + result.bonus}
        best={result.best}
        newBadges={badges}
        onReplay={start}
        detail={`Encontraste las 6 parejas en ${attempts} intentos. Cada pareja acertada quedó registrada en tu repaso.`}
      />
    );
  }

  if (phase === "intro") {
    return (
      <div className="page-stack game-play-page">
        <Link to="/juegos" className="auth-back"><ArrowLeft size={16} /> Volver a juegos</Link>
        <PageHeader eyebrow="Juego · Memorama" title="Encuentra las parejas" subtitle="Relaciona cada clave con su producto y presentación. Seis parejas, sin prisa." actions={<Pill tone="violet"><Sparkles size={14} /> +8 XP por pareja</Pill>} />
        <div className="game-intro-grid">
          <Card className="game-intro-card">
            <span className="game-intro-icon tone-violet"><Grid2X2 size={28} /></span>
            <h2>Clave ↔ producto</h2>
            <p>Voltea dos cartas. Si la clave corresponde al producto, la pareja queda descubierta. Si no, se vuelven a ocultar.</p>
            <div className="game-facts">
              <span>6 parejas</span>
              <span>12 cartas</span>
              <span>Sin límite de tiempo</span>
            </div>
            <Button size="lg" loading={finishing} onClick={start} icon={<Grid2X2 size={18} />}>Comenzar memorama</Button>
          </Card>
          <Card className="game-preview-card">
            <span className="eyebrow">Vista previa</span>
            <div className="memory-mini-grid">
              {preview.map((med, index) => (
                <div className={`memory-mini ${index % 2 ? "is-product" : ""}`} key={med.id}>
                  {index % 2 ? <span>{med.nombre}</span> : <strong>{med.clave}</strong>}
                </div>
              ))}
            </div>
            <p>Los productos incluyen presentación y cantidad para no confundir presentaciones del mismo medicamento.</p>
          </Card>
        </div>
      </div>
    );
  }

  const productCards = cards.filter((card) => card.kind === "producto");
  return (
    <div className="page-stack game-play-page">
      <div className="game-topbar">
        <Link to="/juegos" className="text-button"><ArrowLeft size={16} /> Juegos</Link>
        <div className="game-progress">
          <span>{matchedPairs} / {PAIRS} parejas</span>
          <ProgressBar value={(matchedPairs / PAIRS) * 100} tone="violet" height={7} />
        </div>
        <span className="game-xp-chip"><Sparkles size={14} /> {earnedXp} XP</span>
      </div>
      <div className="memory-board" aria-label="Tablero de memorama">
        {cards.map((card) => {
          const isVisible = card.matched || flipped.includes(card.id);
          return (
            <button
              key={card.id}
              type="button"
              className={`memory-card ${isVisible ? "is-visible" : ""} ${card.matched ? "is-matched" : ""} ${card.kind === "producto" ? "memory-product" : "memory-key"}`}
              onClick={() => void flip(card)}
              disabled={card.matched || locked}
              aria-label={isVisible ? card.text : "Carta oculta"}
            >
              <span className="memory-card-inner">
                <span className="memory-face memory-back"><Grid2X2 size={22} /></span>
                <span className="memory-face memory-front">
                  {card.kind === "clave" ? <strong>{card.text}</strong> : <span>{card.text}</span>}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      <div className="game-footnote">
        <RotateCcw size={15} /> {attempts} intentos · encuentra las 6 parejas para completar
      </div>
      {finishing ? <p className="game-saving">Guardando partida…</p> : null}
      <p className="sr-only">{productCards.length} productos disponibles.</p>
    </div>
  );
}


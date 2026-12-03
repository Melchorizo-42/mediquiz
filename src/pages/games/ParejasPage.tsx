import { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Puzzle, RotateCcw, Sparkles } from "lucide-react";
import { useApiQuery } from "../../lib/useApiQuery";
import { useSound } from "../../lib/SoundContext";
import { useToast } from "../../lib/ToastContext";
import { useStudyTimer } from "../../lib/useStudyTimer";
import { completeGame, productLabel, recordGameAttempt, sample } from "../../lib/gameApi";
import type { Badge, CatalogResponse, Medication } from "../../lib/types";
import { GameResult } from "../../components/GameResult";
import { Button, Card, ErrorState, PageHeader, PageSkeleton, Pill, ProgressBar } from "../../components/ui";

const PAIRS = 6;

export function ParejasPage() {
  const catalog = useApiQuery<CatalogResponse>("/api/medications?pageSize=100");
  const { play } = useSound();
  const toast = useToast();
  const [phase, setPhase] = useState<"intro" | "active" | "result">("intro");
  const [selected, setSelected] = useState<Medication[]>([]);
  const [products, setProducts] = useState<Medication[]>([]);
  const [keyId, setKeyId] = useState<number | null>(null);
  const [matched, setMatched] = useState<number[]>([]);
  const [wrongId, setWrongId] = useState<number | null>(null);
  const [locked, setLocked] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [xp, setXp] = useState(0);
  const [badges, setBadges] = useState<Badge[]>([]);
  const [result, setResult] = useState<{ bonus: number; best: number } | null>(null);
  const [finishing, setFinishing] = useState(false);
  const startedAt = useRef(Date.now());
  const completedRef = useRef(false);
  useStudyTimer(phase === "active");

  const meds = useMemo(() => (catalog.data?.items ?? []).filter((med) => med.clave && med.nombre && med.presentacion), [catalog.data]);

  const start = () => {
    if (meds.length < PAIRS) {
      toast.error("Catálogo insuficiente", "Necesitas al menos 6 medicamentos con presentación.");
      return;
    }
    const picked = sample(meds, PAIRS);
    setSelected(picked);
    setProducts(sample(picked, picked.length));
    setKeyId(null);
    setMatched([]);
    setWrongId(null);
    setLocked(false);
    setAttempts(0);
    setXp(0);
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
      const completion = await completeGame("parejas", PAIRS, PAIRS, seconds);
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

  const chooseProduct = async (product: Medication) => {
    if (!keyId || locked || matched.includes(product.id)) return;
    const keyMed = selected.find((med) => med.id === keyId);
    if (!keyMed) return;
    setAttempts((value) => value + 1);
    setLocked(true);
    if (keyMed.id === product.id) {
      try {
        const attempt = await recordGameAttempt("parejas", product.id, true);
        setXp((value) => value + attempt.xp);
        if (attempt.newBadges.length) setBadges((old) => [...old, ...attempt.newBadges]);
      } catch {
        // Continúa aunque falle el registro.
      }
      const nextMatched = [...matched, product.id];
      setMatched(nextMatched);
      setKeyId(null);
      setLocked(false);
      play("correct");
      if (nextMatched.length === PAIRS) void finish();
    } else {
      try {
        await recordGameAttempt("parejas", keyMed.id, false);
      } catch {
        // Continúa.
      }
      setWrongId(product.id);
      play("wrong");
      window.setTimeout(() => {
        setWrongId(null);
        setKeyId(null);
        setLocked(false);
      }, 700);
    }
  };

  if (catalog.loading) return <PageSkeleton />;
  if (catalog.error) return <ErrorState message={catalog.error} onRetry={catalog.refresh} />;

  if (phase === "result" && result) {
    return (
      <GameResult
        title="Parejas completadas"
        score={PAIRS}
        total={PAIRS}
        xp={xp + result.bonus}
        best={result.best}
        newBadges={badges}
        onReplay={start}
        detail={`Uniste las 6 parejas en ${attempts} intentos. Las claves y productos acertados ya están en tu progreso.`}
      />
    );
  }

  if (phase === "intro") {
    return (
      <div className="page-stack game-play-page">
        <Link to="/juegos" className="auth-back"><ArrowLeft size={16} /> Volver a juegos</Link>
        <PageHeader eyebrow="Juego · Relacionar parejas" title="Une cada clave con su producto" subtitle="Selecciona una clave y luego el producto que le corresponde. Presentación y cantidad incluidas." actions={<Pill tone="blue"><Sparkles size={14} /> +8 XP por pareja</Pill>} />
        <div className="game-intro-grid">
          <Card className="game-intro-card">
            <span className="game-intro-icon tone-blue"><Puzzle size={28} /></span>
            <h2>Seis claves, seis productos</h2>
            <p>Las claves están a la izquierda y los productos a la derecha. Cada acierto suma XP y refuerza tu memoria; los fallos vuelven en el repaso.</p>
            <div className="game-facts"><span>6 parejas</span><span>Sin tiempo</span><span>Clave ↔ producto</span></div>
            <Button size="lg" onClick={start} icon={<ArrowRight size={18} />}>Comenzar</Button>
          </Card>
          <Card className="game-preview-card">
            <span className="eyebrow">Cómo se juega</span>
            <div className="pair-demo">
              <span className="pair-demo-key">0104</span>
              <ArrowRight size={16} />
              <span className="pair-demo-product">PARACETAMOL · 500 mg · Tabletas · 10 tabletas</span>
            </div>
            <p>No hay pistas: si dudas, puedes fallar y aprender. El error también cuenta para tu repaso inteligente.</p>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="page-stack game-play-page">
      <div className="game-topbar">
        <Link to="/juegos" className="text-button"><ArrowLeft size={16} /> Juegos</Link>
        <div className="game-progress">
          <span>{matched.length} / {PAIRS} parejas</span>
          <ProgressBar value={(matched.length / PAIRS) * 100} tone="blue" height={7} />
        </div>
        <span className="game-xp-chip"><Sparkles size={14} /> {xp} XP</span>
      </div>
      <div className="pairs-board">
        <div className="pairs-column">
          <span className="pairs-title">Claves</span>
          {selected.map((med) => (
            <button
              key={med.id}
              type="button"
              className={`pair-key ${keyId === med.id ? "is-selected" : ""} ${matched.includes(med.id) ? "is-matched" : ""}`}
              onClick={() => !matched.includes(med.id) && setKeyId(med.id)}
              disabled={matched.includes(med.id) || locked}
            >
              {med.clave}
            </button>
          ))}
        </div>
        <div className="pairs-column">
          <span className="pairs-title">Productos</span>
          {products.map((med) => (
            <button
              key={med.id}
              type="button"
              className={`pair-product ${wrongId === med.id ? "is-wrong" : ""} ${matched.includes(med.id) ? "is-matched" : ""}`}
              onClick={() => void chooseProduct(med)}
              disabled={matched.includes(med.id) || locked}
            >
              {productLabel(med)}
            </button>
          ))}
        </div>
      </div>
      <div className="game-footnote"><RotateCcw size={15} /> {attempts} intentos · elige una clave y después su producto</div>
      {finishing ? <p className="game-saving">Guardando partida…</p> : null}
    </div>
  );
}


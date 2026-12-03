import { Link } from "react-router-dom";
import { ArrowLeft, RotateCcw, Sparkles, Trophy } from "lucide-react";
import type { Badge } from "../lib/types";
import { BadgeMedallion, Button, Card, Ring } from "./ui";

export function GameResult({
  title,
  score,
  total,
  xp,
  best,
  newBadges,
  onReplay,
  detail,
}: {
  title: string;
  score: number;
  total: number;
  xp: number;
  best?: number;
  newBadges: Badge[];
  onReplay: () => void;
  detail?: string;
}) {
  const percent = total ? Math.round((score / total) * 100) : 0;
  return (
    <div className="page-stack game-result-page">
      <Card className="result-hero game-result-hero">
        <div className="result-ring-wrap">
          <Ring value={percent} size={170} stroke={12} label={`${score}/${total}`} sublabel="aciertos" tone={percent >= 70 ? "green" : "amber"} />
        </div>
        <div className="result-copy">
          <span className="eyebrow">{title}</span>
          <h1>{percent === 100 ? "Ronda perfecta" : percent >= 70 ? "Muy buen ritmo" : "La práctica hace la diferencia"}</h1>
          <p>
            {detail ?? `Conseguiste ${score} de ${total} aciertos. Cada intento ya quedó registrado en tu progreso.`}
          </p>
          <div className="result-stats">
            <div><strong>{score}</strong><span>aciertos</span></div>
            <div><strong>{total - score}</strong><span>por mejorar</span></div>
            <div><strong>+{xp}</strong><span>XP</span></div>
            {best !== undefined ? <div><strong>{best}</strong><span>récord</span></div> : null}
          </div>
          {newBadges.length ? (
            <div className="result-badges">
              {newBadges.map((badge) => <BadgeMedallion key={badge.id} badge={badge} size={40} />)}
              <span>{newBadges.map((b) => b.title).join(" · ")}</span>
            </div>
          ) : null}
          <div className="result-actions">
            <Button onClick={onReplay} icon={<RotateCcw size={17} />}>Jugar otra vez</Button>
            <Link to="/juegos"><Button variant="secondary" icon={<ArrowLeft size={17} />}>Volver a juegos</Button></Link>
            <Link to="/estadisticas"><Button variant="ghost" icon={<Trophy size={16} />}>Ver estadísticas</Button></Link>
          </div>
        </div>
      </Card>
      <div className="game-result-tip">
        <Sparkles size={17} />
        <p>Las respuestas correctas también alimentan tu repetición espaciada. Los errores volverán pronto para reforzarse.</p>
      </div>
    </div>
  );
}

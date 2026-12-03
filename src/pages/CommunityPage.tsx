import { useState } from "react";
import { Crown, Flame, Medal, Sparkles, Target, Trophy, Users } from "lucide-react";
import { useApiQuery } from "../lib/useApiQuery";
import type { CommunityResponse, CommunityEntry } from "../lib/types";
import { Avatar, Card, ErrorState, LevelPill, PageHeader, PageSkeleton, Pill, ProgressBar, Segmented } from "../components/ui";

const PODIUM_STYLES = ["podium-gold", "podium-silver", "podium-bronze"];

function RankRow({ entry, valueLabel }: { entry: CommunityEntry; valueLabel: string }) {
  return (
    <div className={`rank-row ${entry.isMe ? "is-me" : ""}`}>
      <span className="rank-number">{entry.rank}</span>
      <Avatar name={entry.name} size={38} tone={entry.rank} />
      <span className="rank-person">
        <strong>{entry.name} {entry.isMe ? <em>(tú)</em> : null}</strong>
        <small><LevelPill level={entry.level} compact /> {entry.mastered} dominadas</small>
      </span>
      <span className="rank-value">
        <strong>{valueLabel === "semana" ? entry.weekXp : entry.xp}</strong>
        <small>XP {valueLabel}</small>
      </span>
    </div>
  );
}

export function CommunityPage() {
  const [range, setRange] = useState<"week" | "all">("week");
  const query = useApiQuery<CommunityResponse>(`/api/community?range=${range}`);
  const data = query.data;

  if (query.loading) return <PageSkeleton />;
  if (query.error || !data) return <ErrorState message={query.error ?? "No se pudo cargar la comunidad."} onRetry={query.refresh} />;

  const [first, second, third] = data.leaderboard;
  const rest = data.leaderboard.filter((entry) => entry.rank > 3);
  const meInList = data.leaderboard.some((entry) => entry.isMe);
  const valueLabel = range === "week" ? "semana" : "general";
  const challengePercent = Math.min(100, (data.weeklyChallenge.progress / data.weeklyChallenge.target) * 100);

  return (
    <div className="page-stack community-page">
      <PageHeader
        eyebrow="Equipo"
        title="Comunidad MEDIQUIZ"
        subtitle="Una competencia amistosa para mantener el hábito. Cada persona avanza a su ritmo y nadie puede modificar el progreso de otra."
        actions={
          <Segmented
            value={range}
            ariaLabel="Periodo de clasificación"
            onChange={setRange}
            options={[
              { value: "week", label: "Esta semana" },
              { value: "all", label: "Histórico" },
            ]}
          />
        }
      />

      <section className="community-hero">
        <div className="community-hero-copy">
          <span className="hero-kicker"><span className="live-dot" /> Clasificación del equipo</span>
          <h2>El mejor repaso es el que se vuelve hábito.</h2>
          <p>Suma XP estudiando, completando quizzes y manteniendo tu racha. La tabla se actualiza con cada respuesta registrada.</p>
          <div className="community-hero-stats">
            <div><strong>#{data.me?.rank ?? "—"}</strong><span>Tu posición {range === "week" ? "semanal" : "histórica"}</span></div>
            <div><strong>{data.me?.weekXp ?? 0}</strong><span>XP esta semana</span></div>
            <div><strong>{data.totalParticipants}</strong><span>Participantes</span></div>
          </div>
        </div>
        <div className="community-hero-challenge">
          <span className="challenge-icon"><Target size={22} /></span>
          <span className="eyebrow">Desafío semanal</span>
          <h3>Completa 5 retos diarios</h3>
          <p>{data.weeklyChallenge.progress} de {data.weeklyChallenge.target} completados esta semana.</p>
          <ProgressBar value={challengePercent} tone={challengePercent >= 100 ? "green" : "amber"} height={9} />
          <small>{challengePercent >= 100 ? "¡Desafío completado!" : "Cada reto diario cuenta una vez."}</small>
        </div>
      </section>

      {data.leaderboard.length === 0 ? (
        <Card className="community-empty">
          <Users size={26} />
          <h3>Aún no hay participantes</h3>
          <p>Cuando tu equipo empiece a estudiar, la clasificación aparecerá aquí.</p>
        </Card>
      ) : (
        <>
          <div className="podium">
            {second ? (
              <div className="podium-item podium-second">
                <span className="podium-crown"><Medal size={18} /></span>
                <Avatar name={second.name} size={56} tone={2} />
                <strong>{second.name}</strong>
                <span>{range === "week" ? second.weekXp : second.xp} XP</span>
                <small>{second.mastered} dominadas</small>
                <span className="podium-base">2</span>
              </div>
            ) : <div />}
            {first ? (
              <div className="podium-item podium-first">
                <span className="podium-crown"><Crown size={22} /></span>
                <Avatar name={first.name} size={70} tone={0} />
                <strong>{first.name}</strong>
                <span>{range === "week" ? first.weekXp : first.xp} XP</span>
                <small>{first.mastered} dominadas</small>
                <span className="podium-base">1</span>
              </div>
            ) : null}
            {third ? (
              <div className="podium-item podium-third">
                <span className="podium-crown"><Medal size={18} /></span>
                <Avatar name={third.name} size={56} tone={3} />
                <strong>{third.name}</strong>
                <span>{range === "week" ? third.weekXp : third.xp} XP</span>
                <small>{third.mastered} dominadas</small>
                <span className="podium-base">3</span>
              </div>
            ) : <div />}
          </div>

          <Card className="leaderboard-card">
            <div className="leaderboard-head">
              <div>
                <h2>Clasificación</h2>
                <p>{range === "week" ? "XP ganado desde el lunes" : "XP acumulado desde tu registro"}</p>
              </div>
              <Pill tone="blue"><Sparkles size={14} /> Actualizado con cada respuesta</Pill>
            </div>
            {rest.length ? (
              <div className="rank-list">
                {rest.map((entry) => <RankRow key={entry.id} entry={entry} valueLabel={valueLabel} />)}
              </div>
            ) : (
              <div className="rank-list-empty">Los tres primeros lugares están en el podio.</div>
            )}
            {!meInList && data.me ? (
              <div className="my-rank">
                <span className="my-rank-label">Tu posición</span>
                <RankRow entry={data.me} valueLabel={valueLabel} />
              </div>
            ) : null}
          </Card>
        </>
      )}

      <div className="community-note">
        <Trophy size={18} />
        <div>
          <strong>Competencia amistosa</strong>
          <p>La clasificación solo muestra nombre y estadísticas de estudio. El correo y el progreso detallado de cada persona son privados y no se pueden editar desde aquí.</p>
        </div>
        <Pill tone="green"><Flame size={13} /> Constancia &gt; velocidad</Pill>
      </div>
    </div>
  );
}

import { Link } from "react-router-dom";
import { Activity, ArrowRight, BookOpen, CheckCircle2, Clock3, FileUp, Ticket, TriangleAlert, UserCheck, Users } from "lucide-react";
import { useApiQuery } from "../../lib/useApiQuery";
import { formatDateTime, plural } from "../../lib/format";
import type { AdminOverview } from "../../lib/types";
import { Button, Card, EmptyState, ErrorState, PageSkeleton, Pill, SectionTitle, StatCard } from "../../components/ui";

export function AdminOverview({ onNavigate }: { onNavigate: (tab: string) => void }) {
  const query = useApiQuery<AdminOverview>("/api/admin/overview");
  const data = query.data;

  if (query.loading) return <PageSkeleton />;
  if (query.error || !data) return <ErrorState message={query.error ?? "No se pudo cargar el resumen."} onRetry={query.refresh} />;

  return (
    <div className="admin-section">
      <div className="stats-grid admin-stats">
        <StatCard icon={<Users size={20} />} label="Usuarios" value={data.users} hint="Con acceso a la plataforma" tone="blue" />
        <StatCard icon={<BookOpen size={20} />} label="Claves en catálogo" value={data.medications} hint={`${data.incomplete} con datos por revisar`} tone="green" />
        <StatCard icon={<Activity size={20} />} label="Activos hoy" value={data.activeToday} hint={`${data.attemptsToday} respuestas hoy`} tone="amber" />
        <StatCard icon={<Ticket size={20} />} label="Invitaciones activas" value={data.invites.active} hint={`${plural(data.invites.total, "creada", "creadas")} en total`} tone="violet" />
      </div>

      <div className="admin-overview-grid">
        <Card className="admin-quick-card">
          <SectionTitle title="Tareas frecuentes" subtitle="Todo lo que necesitas, a un clic." />
          <div className="admin-quick-list">
            <button type="button" onClick={() => onNavigate("importar")}>
              <span className="stat-icon tone-blue"><FileUp size={20} /></span>
              <span><strong>Importar un documento</strong><small>PDF, Word o Excel con vista previa</small></span>
              <ArrowRight size={17} />
            </button>
            <button type="button" onClick={() => onNavigate("catalogo")}>
              <span className="stat-icon tone-green"><BookOpen size={20} /></span>
              <span><strong>Revisar el catálogo</strong><small>Editar claves y enriquecer datos</small></span>
              <ArrowRight size={17} />
            </button>
            <button type="button" onClick={() => onNavigate("invitaciones")}>
              <span className="stat-icon tone-violet"><Ticket size={20} /></span>
              <span><strong>Invitar a un compañero</strong><small>Genera un código de un solo uso</small></span>
              <ArrowRight size={17} />
            </button>
            <button type="button" onClick={() => onNavigate("usuarios")}>
              <span className="stat-icon tone-amber"><Users size={20} /></span>
              <span><strong>Ver al equipo</strong><small>Actividad y progreso general</small></span>
              <ArrowRight size={17} />
            </button>
          </div>
        </Card>

        <Card className="admin-alert-card">
          <span className="admin-alert-icon"><TriangleAlert size={22} /></span>
          <span className="eyebrow">Calidad del catálogo</span>
          <h2>{data.incomplete} registros con datos por revisar</h2>
          <p>El documento inicial no indica la concentración en varias presentaciones. MEDIQUIZ no la inventa: se muestra como “no indicada” hasta que se complete con una fuente oficial y revisión humana.</p>
          <div className="admin-alert-actions">
            <Button variant="secondary" onClick={() => onNavigate("catalogo")} icon={<BookOpen size={16} />}>Revisar catálogo</Button>
            <a href="/api/admin/export.csv" className="text-link">Exportar CSV <ArrowRight size={15} /></a>
          </div>
        </Card>
      </div>

      <div className="admin-overview-grid">
        <Card className="admin-imports-card">
          <SectionTitle
            title="Importaciones recientes"
            subtitle="Todo lo que entró al catálogo"
            action={<button type="button" className="text-link" onClick={() => onNavigate("importar")}>Nueva importación <ArrowRight size={15} /></button>}
          />
          {data.imports.length ? (
            <div className="admin-import-list">
              {data.imports.map((item) => (
                <div className="admin-import-row" key={item.id}>
                  <span className="admin-import-icon"><FileUp size={17} /></span>
                  <div>
                    <strong>{item.filename}</strong>
                    <small>{formatDateTime(item.created_at)} · {item.user_name || "Sistema"} · {item.kind.toUpperCase()}</small>
                  </div>
                  <div className="admin-import-counts">
                    <span className="ok">+{item.created}</span>
                    <span className="edit">{item.updated} editados</span>
                    <span className="skip">{item.skipped} omitidos</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState icon={<FileUp size={22} />} title="Aún no hay importaciones" message="Cuando importes tu primer documento, aparecerá aquí." />
          )}
        </Card>

        <Card className="admin-top-card">
          <SectionTitle title="Top del equipo" subtitle="Por experiencia acumulada" />
          {data.topUsers.length ? (
            <div className="admin-top-list">
              {data.topUsers.map((item, index) => (
                <div key={item.id} className="admin-top-row">
                  <span className={`admin-top-rank rank-${index + 1}`}>{index + 1}</span>
                  <div><strong>{item.name}</strong><small>{item.xp} XP acumulados</small></div>
                  {index === 0 ? <Pill tone="amber"><CheckCircle2 size={13} /> Líder</Pill> : null}
                </div>
              ))}
            </div>
          ) : <p className="muted">Aún no hay actividad.</p>}
          <Link to="/comunidad" className="text-link admin-top-link">Ver clasificación completa <ArrowRight size={15} /></Link>
        </Card>
      </div>

      <div className="admin-footnote">
        <Clock3 size={16} />
        <span>Los datos se guardan en SQLite. Haz respaldos de <code>data/mediquiz.db</code> antes de actualizaciones grandes.</span>
      </div>
    </div>
  );
}

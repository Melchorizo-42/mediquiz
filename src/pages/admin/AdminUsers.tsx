import { useMemo, useState } from "react";
import { Search, ShieldCheck, UserRound, Users } from "lucide-react";
import { useApiQuery } from "../../lib/useApiQuery";
import { formatDate, formatDateTime } from "../../lib/format";
import type { AdminUser } from "../../lib/types";
import { Avatar, Card, ErrorState, PageSkeleton, Pill, SectionTitle } from "../../components/ui";

export function AdminUsers() {
  const query = useApiQuery<{ users: AdminUser[] }>("/api/admin/users");
  const [search, setSearch] = useState("");
  const users = query.data?.users ?? [];
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return users;
    return users.filter((user) => `${user.name} ${user.email} ${user.role}`.toLowerCase().includes(term));
  }, [users, search]);

  if (query.loading) return <PageSkeleton />;
  if (query.error) return <ErrorState message={query.error} onRetry={query.refresh} />;
  const admins = users.filter((user) => user.role === "admin").length;
  const activeToday = users.filter((user) => user.last_activity && new Date(user.last_activity).toDateString() === new Date().toDateString()).length;

  return (
    <div className="admin-section">
      <div className="stats-grid admin-user-stats">
        <Card className="admin-mini-stat"><Users size={19} /><div><strong>{users.length}</strong><span>Usuarios totales</span></div></Card>
        <Card className="admin-mini-stat"><ShieldCheck size={19} /><div><strong>{admins}</strong><span>Administradores</span></div></Card>
        <Card className="admin-mini-stat"><UserRound size={19} /><div><strong>{activeToday}</strong><span>Activos hoy</span></div></Card>
      </div>

      <Card className="admin-users-card">
        <div className="admin-users-head">
          <SectionTitle title="Equipo" subtitle="Datos de acceso y progreso agregado." />
          <div className="catalog-search admin-search">
            <Search size={17} />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar por nombre o correo…" aria-label="Buscar usuario" />
          </div>
        </div>
        <div className="admin-table-wrap">
          <div className="admin-table admin-users-table">
            <div className="admin-tr admin-th">
              <span>Persona</span><span>Rol</span><span>XP</span><span>Dominadas</span><span>Respuestas</span><span>Última actividad</span><span>Alta</span>
            </div>
            {filtered.map((user) => (
              <div className="admin-tr" key={user.id}>
                <span className="admin-person">
                  <Avatar name={user.name} size={34} />
                  <span><strong>{user.name}</strong><small>{user.email}</small></span>
                </span>
                <span>{user.role === "admin" ? <Pill tone="violet"><ShieldCheck size={12} /> Admin</Pill> : <Pill tone="slate">Usuario</Pill>}</span>
                <span className="admin-number">{user.xp}</span>
                <span className="admin-number">{user.mastered}</span>
                <span className="admin-number">{user.attempts}</span>
                <span className="admin-muted">{formatDateTime(user.last_activity)}</span>
                <span className="admin-muted">{formatDate(user.created_at)}</span>
              </div>
            ))}
            {!filtered.length ? <div className="admin-no-results">No hay usuarios que coincidan con “{search}”.</div> : null}
          </div>
        </div>
        <p className="admin-table-note">Los correos solo son visibles para administradores. No es posible editar el progreso de otra persona desde esta pantalla.</p>
      </Card>
    </div>
  );
}

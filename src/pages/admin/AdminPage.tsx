import { useSearchParams } from "react-router-dom";
import { BarChart3, BookOpen, FileUp, ShieldCheck, Ticket, Users } from "lucide-react";
import { useAuth } from "../../lib/AuthContext";
import { AdminOverview } from "./AdminOverview";
import { AdminCatalog } from "./AdminCatalog";
import { AdminImport } from "./AdminImport";
import { AdminInvites } from "./AdminInvites";
import { AdminUsers } from "./AdminUsers";
import { Avatar, LevelPill, Pill } from "../../components/ui";

const TABS = [
  { id: "overview", label: "Resumen", icon: BarChart3 },
  { id: "catalogo", label: "Catálogo", icon: BookOpen },
  { id: "importar", label: "Importar", icon: FileUp },
  { id: "invitaciones", label: "Invitaciones", icon: Ticket },
  { id: "usuarios", label: "Usuarios", icon: Users },
] as const;

export function AdminPage() {
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const tab = (TABS.find((item) => item.id === params.get("tab"))?.id ?? "overview") as (typeof TABS)[number]["id"];
  const setTab = (next: string) => setParams({ tab: next }, { replace: true });

  return (
    <div className="admin-page">
      <header className="page-head admin-head">
        <div>
          <span className="eyebrow">Solo administradores</span>
          <h1>Administración</h1>
          <p>Gestiona el catálogo, las invitaciones y el equipo. Los cambios se registran con fecha y fuente.</p>
        </div>
        <div className="admin-user">
          <Avatar name={user?.name ?? "Admin"} size={40} />
          <div><strong>{user?.name}</strong><small><LevelPill level={user?.level ?? { number: 1, name: "Curioso" }} compact /></small></div>
          <Pill tone="violet"><ShieldCheck size={13} /> Admin</Pill>
        </div>
      </header>

      <nav className="admin-tabs" aria-label="Secciones de administración">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" className={tab === id ? "is-active" : ""} onClick={() => setTab(id)} aria-current={tab === id ? "page" : undefined}>
            <Icon size={17} />
            {label}
          </button>
        ))}
      </nav>

      <div className="admin-content">
        {tab === "overview" ? <AdminOverview onNavigate={setTab} /> : null}
        {tab === "catalogo" ? <AdminCatalog /> : null}
        {tab === "importar" ? <AdminImport onNavigate={setTab} /> : null}
        {tab === "invitaciones" ? <AdminInvites /> : null}
        {tab === "usuarios" ? <AdminUsers /> : null}
      </div>
    </div>
  );
}

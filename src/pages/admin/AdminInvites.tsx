import { useState, type FormEvent } from "react";
import { CalendarDays, Copy, Link2, Plus, ShieldOff, Ticket, Users } from "lucide-react";
import { api, ApiError } from "../../lib/api";
import { useApiQuery } from "../../lib/useApiQuery";
import { useToast } from "../../lib/ToastContext";
import { formatDate, plural } from "../../lib/format";
import type { Invite } from "../../lib/types";
import { Button, Card, ConfirmDialog, EmptyState, ErrorState, PageSkeleton, Pill, SectionTitle } from "../../components/ui";

function status(invite: Invite): { label: string; tone: string } {
  if (invite.revoked) return { label: "Revocada", tone: "rose" };
  if (invite.expires_at && new Date(invite.expires_at).getTime() < Date.now()) return { label: "Vencida", tone: "slate" };
  if (invite.uses >= invite.max_uses) return { label: "Agotada", tone: "amber" };
  return { label: "Activa", tone: "green" };
}

export function AdminInvites() {
  const query = useApiQuery<{ invites: Invite[] }>("/api/admin/invites");
  const toast = useToast();
  const [note, setNote] = useState("");
  const [maxUses, setMaxUses] = useState(1);
  const [expiresDays, setExpiresDays] = useState(30);
  const [creating, setCreating] = useState(false);
  const [revoking, setRevoking] = useState<Invite | null>(null);
  const [revokeBusy, setRevokeBusy] = useState(false);
  const [copied, setCopied] = useState("");

  const create = async (event: FormEvent) => {
    event.preventDefault();
    setCreating(true);
    try {
      await api.post("/api/admin/invites", { note: note.trim(), maxUses, expiresDays });
      setNote("");
      setMaxUses(1);
      setExpiresDays(30);
      await query.refresh();
      toast.success("Invitación creada", "Comparte el enlace con tu compañero.");
    } catch (error) {
      toast.error("No se pudo crear la invitación", error instanceof ApiError ? error.message : "Intenta de nuevo.");
    } finally {
      setCreating(false);
    }
  };

  const copy = async (invite: Invite) => {
    const url = `${window.location.origin}/registro?invite=${encodeURIComponent(invite.code)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(invite.code);
      toast.success("Enlace copiado", url);
      window.setTimeout(() => setCopied(""), 2000);
    } catch {
      window.prompt("Copia el enlace de invitación:", url);
    }
  };

  const revoke = async () => {
    if (!revoking) return;
    setRevokeBusy(true);
    try {
      await api.patch(`/api/admin/invites/${encodeURIComponent(revoking.code)}`, { revoked: true });
      toast.success("Invitación revocada");
      setRevoking(null);
      await query.refresh();
    } catch (error) {
      toast.error("No se pudo revocar", error instanceof ApiError ? error.message : "Intenta de nuevo.");
    } finally {
      setRevokeBusy(false);
    }
  };

  if (query.loading) return <PageSkeleton />;
  if (query.error || !query.data) return <ErrorState message={query.error ?? "No se pudieron cargar las invitaciones."} onRetry={query.refresh} />;
  const invites = query.data.invites;
  const active = invites.filter((invite) => status(invite).label === "Activa").length;
  const used = invites.reduce((sum, invite) => sum + invite.uses, 0);

  return (
    <div className="admin-section admin-invites">
      <div className="admin-invite-grid">
        <Card className="invite-form-card">
          <SectionTitle title="Nueva invitación" subtitle="Acceso privado, un código a la vez." />
          <form onSubmit={create} className="stack-form">
            <label className="field">
              <span className="field-label">Nota interna (opcional)</span>
              <input value={note} onChange={(event) => setNote(event.target.value)} maxLength={120} placeholder="Ej. Equipo de enfermería turno matutino" />
              <span className="field-hint">Solo la ven los administradores.</span>
            </label>
            <div className="field-grid">
              <label className="field">
                <span className="field-label">Usos permitidos</span>
                <input type="number" min={1} max={100} value={maxUses} onChange={(event) => setMaxUses(Number(event.target.value))} />
              </label>
              <label className="field">
                <span className="field-label">Vence en (días)</span>
                <input type="number" min={0} max={365} value={expiresDays} onChange={(event) => setExpiresDays(Number(event.target.value))} />
                <span className="field-hint">0 = sin vencimiento.</span>
              </label>
            </div>
            <Button type="submit" loading={creating} icon={<Plus size={17} />}>Crear invitación</Button>
          </form>
          <div className="invite-security-note">
            <ShieldOff size={17} />
            <p>Comparte el enlace solo con personas de tu equipo. Puedes revocar el acceso antes de que se use.</p>
          </div>
        </Card>

        <div className="invite-summary">
          <Card className="invite-summary-card">
            <span className="stat-icon tone-green"><Ticket size={20} /></span>
            <div><strong>{active}</strong><span>invitaciones activas</span></div>
          </Card>
          <Card className="invite-summary-card">
            <span className="stat-icon tone-blue"><Users size={20} /></span>
            <div><strong>{used}</strong><span>accesos utilizados</span></div>
          </Card>
          <Card className="invite-summary-card">
            <span className="stat-icon tone-amber"><CalendarDays size={20} /></span>
            <div><strong>{invites.length}</strong><span>códigos creados</span></div>
          </Card>
        </div>
      </div>

      <Card className="invite-list-card">
        <SectionTitle title="Invitaciones" subtitle={`${plural(invites.length, "código", "códigos")} en total`} />
        {invites.length ? (
          <div className="invite-list">
            {invites.map((invite) => {
              const state = status(invite);
              return (
                <div className="invite-row" key={invite.code}>
                  <div className="invite-code">
                    <span><Link2 size={15} /> {invite.code}</span>
                    <small>{invite.note || "Sin nota"} · Creada por {invite.creator || "—"}</small>
                  </div>
                  <div className="invite-uses">
                    <strong>{invite.uses} / {invite.max_uses}</strong>
                    <small>usos</small>
                  </div>
                  <div className="invite-date">
                    <span>{invite.expires_at ? `Vence ${formatDate(invite.expires_at)}` : "Sin vencimiento"}</span>
                    <Pill tone={state.tone}>{state.label}</Pill>
                  </div>
                  <div className="invite-actions">
                    <Button size="sm" variant="secondary" onClick={() => void copy(invite)} icon={<Copy size={15} />}>{copied === invite.code ? "Copiado" : "Copiar enlace"}</Button>
                    {state.label === "Activa" ? <Button size="sm" variant="ghost" onClick={() => setRevoking(invite)}>Revocar</Button> : null}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <EmptyState icon={<Ticket size={24} />} title="Todavía no hay invitaciones" message="Crea la primera con el formulario de la izquierda." />
        )}
      </Card>

      <ConfirmDialog
        open={Boolean(revoking)}
        title="Revocar invitación"
        message={<>El código <strong>{revoking?.code}</strong> dejará de funcionar de inmediato. Quienes ya crearon su cuenta conservan el acceso.</>}
        confirmLabel="Revocar"
        danger
        loading={revokeBusy}
        onCancel={() => setRevoking(null)}
        onConfirm={() => void revoke()}
      />
    </div>
  );
}

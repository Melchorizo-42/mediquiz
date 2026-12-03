import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Check, Download, LogOut, Mail, ShieldCheck, Smartphone, Sparkles, Volume2, VolumeX, X } from "lucide-react";
import { useAuth } from "../lib/AuthContext";
import { useSound } from "../lib/SoundContext";
import { useToast } from "../lib/ToastContext";
import { useInstallPrompt } from "../lib/useInstallPrompt";
import { api } from "../lib/api";
import { useApiQuery } from "../lib/useApiQuery";
import { formatDate } from "../lib/format";
import type { Stats, User } from "../lib/types";
import { Avatar, Button, Card, LevelPill, PageHeader, Pill, ProgressBar, StatCard } from "../components/ui";

export function ProfilePage() {
  const { user, setUser, logout } = useAuth();
  const { enabled, toggle, play } = useSound();
  const toast = useToast();
  const navigate = useNavigate();
  const statsQuery = useApiQuery<Stats>("/api/stats");
  const { canInstall, installed, install } = useInstallPrompt();
  const [name, setName] = useState(user?.name ?? "");
  const [savingName, setSavingName] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [signOutOpen, setSignOutOpen] = useState(false);

  if (!user) return null;
  const stats = statsQuery.data;

  const saveName = async (event: FormEvent) => {
    event.preventDefault();
    if (name.trim().length < 2) return;
    setSavingName(true);
    try {
      const data = await api.patch<{ user: User }>("/api/auth/profile", { name: name.trim() });
      setUser(data.user);
      play("correct");
      toast.success("Nombre actualizado");
    } catch {
      toast.error("No se pudo actualizar tu nombre");
    } finally {
      setSavingName(false);
    }
  };

  const savePassword = async (event: FormEvent) => {
    event.preventDefault();
    setPasswordError("");
    if (newPassword.length < 8) {
      setPasswordError("La nueva contraseña debe tener al menos 8 caracteres.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("Las contraseñas nuevas no coinciden.");
      return;
    }
    setSavingPassword(true);
    try {
      await api.patch("/api/auth/profile", { currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      play("correct");
      toast.success("Contraseña actualizada", "Usa la nueva la próxima vez que inicies sesión.");
    } catch (error) {
      setPasswordError(error instanceof Error ? error.message : "No se pudo cambiar la contraseña.");
    } finally {
      setSavingPassword(false);
    }
  };

  const doLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="page-stack profile-page">
      <PageHeader eyebrow="Cuenta" title="Mi perfil" subtitle="Tus datos, tu progreso y las preferencias de la aplicación." />

      <section className="profile-hero">
        <div className="profile-identity">
          <Avatar name={user.name} size={76} />
          <div>
            <span className="eyebrow">{user.role === "admin" ? "Administrador" : "Estudiante"}</span>
            <h1>{user.name}</h1>
            <p><Mail size={15} /> {user.email} <span className="dot-sep">·</span> Desde {formatDate(user.createdAt)}</p>
            <div className="profile-pills">
              <LevelPill level={user.level} />
              <Pill tone="green"><Sparkles size={13} /> {user.xp} XP</Pill>
              {user.role === "admin" ? <Pill tone="violet"><ShieldCheck size={13} /> Acceso administrativo</Pill> : null}
            </div>
          </div>
        </div>
        <div className="profile-level">
          <span>Nivel {user.level.number} · {user.level.name}</span>
          <ProgressBar value={user.level.progress * 100} tone="green" height={8} />
          <small>{user.level.nextXp - user.level.xp} XP para el siguiente nivel</small>
        </div>
      </section>

      {stats ? (
        <div className="stats-grid">
          <StatCard icon={<Check size={20} />} label="Claves dominadas" value={stats.metrics.mastered} hint={`de ${stats.metrics.totalMeds}`} tone="green" />
          <StatCard icon={<Sparkles size={20} />} label="XP total" value={user.xp} hint={`${stats.metrics.xpWeek} esta semana`} tone="blue" />
          <StatCard icon={<ShieldCheck size={20} />} label="Precisión" value={`${stats.metrics.accuracy}%`} hint={`${stats.metrics.reviews} respuestas`} tone="amber" />
        </div>
      ) : null}

      <div className="profile-grid">
        <Card className="profile-form-card">
          <div className="card-section-head">
            <div><h2>Datos personales</h2><p>Así te verá tu equipo en la clasificación.</p></div>
          </div>
          <form onSubmit={saveName} className="stack-form">
            <label className="field">
              <span className="field-label">Nombre</span>
              <input value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={80} required />
            </label>
            <label className="field">
              <span className="field-label">Correo electrónico</span>
              <input value={user.email} disabled />
              <span className="field-hint">El correo de acceso no se puede cambiar desde aquí.</span>
            </label>
            <Button type="submit" loading={savingName} disabled={name.trim() === user.name}>Guardar cambios</Button>
          </form>
        </Card>

        <Card className="profile-form-card">
          <div className="card-section-head">
            <div><h2>Seguridad</h2><p>Cambia tu contraseña cuando lo necesites.</p></div>
          </div>
          <form onSubmit={savePassword} className="stack-form">
            <label className="field">
              <span className="field-label">Contraseña actual</span>
              <input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} autoComplete="current-password" required />
            </label>
            <div className="field-grid">
              <label className="field">
                <span className="field-label">Nueva contraseña</span>
                <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" minLength={8} required />
              </label>
              <label className="field">
                <span className="field-label">Confirmar</span>
                <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} autoComplete="new-password" required />
              </label>
            </div>
            {passwordError ? <div className="form-error">{passwordError}</div> : null}
            <Button type="submit" variant="secondary" loading={savingPassword}>Actualizar contraseña</Button>
          </form>
        </Card>

        <Card className="profile-form-card">
          <div className="card-section-head">
            <div><h2>Preferencias</h2><p>Pequeños ajustes para estudiar a tu manera.</p></div>
          </div>
          <div className="preference-row">
            <span className={`pref-icon tone-${enabled ? "green" : "slate"}`}>{enabled ? <Volume2 size={19} /> : <VolumeX size={19} />}</span>
            <div><strong>Sonido</strong><p>Tonos suaves al voltear y responder.</p></div>
            <button type="button" className={`switch ${enabled ? "is-on" : ""}`} onClick={toggle} role="switch" aria-checked={enabled} aria-label="Sonido"><span /></button>
          </div>
          <div className="preference-row">
            <span className="pref-icon tone-blue"><Smartphone size={19} /></span>
            <div><strong>Aplicación instalable</strong><p>{installed ? "MEDIQUIZ ya está instalada en este dispositivo." : canInstall ? "Añádela a tu pantalla de inicio." : "Usa el menú del navegador para instalarla."}</p></div>
            {canInstall ? <Button size="sm" variant="secondary" onClick={() => void install()} icon={<Download size={15} />}>Instalar</Button> : installed ? <Pill tone="green"><Check size={13} /> Instalada</Pill> : null}
          </div>
          <div className="preference-row">
            <span className="pref-icon tone-rose"><LogOut size={19} /></span>
            <div><strong>Cerrar sesión</strong><p>Tu progreso quedará guardado.</p></div>
            <Button size="sm" variant="ghost" onClick={() => setSignOutOpen(true)}>Salir</Button>
          </div>
        </Card>
      </div>

      {signOutOpen ? (
        <div className="inline-confirm">
          <span>¿Cerrar sesión en este dispositivo?</span>
          <div>
            <Button variant="ghost" size="sm" onClick={() => setSignOutOpen(false)} icon={<X size={15} />}>Cancelar</Button>
            <Button variant="danger" size="sm" onClick={() => void doLogout()} icon={<LogOut size={15} />}>Cerrar sesión</Button>
          </div>
        </div>
      ) : null}

      <Card className="profile-disclaimer">
        <ShieldCheck size={20} />
        <div>
          <strong>Privacidad y uso responsable</strong>
          <p>Tu correo y tu progreso detallado son privados. La comunidad solo muestra tu nombre, nivel y estadísticas agregadas. MEDIQUIZ es una herramienta de memorización, no una guía de prescripción.</p>
        </div>
      </Card>
    </div>
  );
}

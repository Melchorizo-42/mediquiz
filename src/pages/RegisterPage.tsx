import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, KeyRound, LockKeyhole, Mail, ShieldCheck, UserRound, XCircle } from "lucide-react";
import { useAuth } from "../lib/AuthContext";
import { api, ApiError } from "../lib/api";
import { Button } from "../components/ui";
import { Logo } from "../components/Logo";

interface InviteCheck {
  valid: boolean;
  problem: string | null;
  note: string;
  remaining: number;
}

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const initialCode = params.get("invite") ?? "";
  const [code, setCode] = useState(initialCode.toUpperCase());
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [invite, setInvite] = useState<InviteCheck | null>(null);

  useEffect(() => {
    const clean = code.trim();
    if (clean.length < 4) {
      setInvite(null);
      return;
    }
    const timer = window.setTimeout(() => {
      api
        .get<InviteCheck>(`/api/auth/invite/${encodeURIComponent(clean)}`)
        .then(setInvite)
        .catch(() => setInvite(null));
    }, 350);
    return () => window.clearTimeout(timer);
  }, [code]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (password.length < 8) {
      setError("La contraseña debe tener al menos 8 caracteres.");
      return;
    }
    if (password !== confirm) {
      setError("Las contraseñas no coinciden.");
      return;
    }
    setLoading(true);
    try {
      await register({ code: code.trim().toUpperCase(), name: name.trim(), email: email.trim(), password });
      navigate("/", { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No pudimos crear tu cuenta. Intenta de nuevo.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page auth-page-register">
      <section className="auth-brand auth-brand-register">
        <div className="auth-brand-top">
          <Logo light />
        </div>
        <div className="auth-brand-copy">
          <span className="auth-kicker">
            <span className="live-dot" /> Acceso por invitación
          </span>
          <h1>
            Tu siguiente nivel
            <br />
            <em>empieza con una clave.</em>
          </h1>
          <p>Únete al espacio privado de tu equipo y convierte el catálogo en memoria activa.</p>
          <div className="register-points">
            <span><CheckCircle2 size={17} /> Progreso individual y privado</span>
            <span><CheckCircle2 size={17} /> Repasos que se adaptan a ti</span>
            <span><CheckCircle2 size={17} /> Retos diarios y competencia amistosa</span>
          </div>
        </div>
        <div className="auth-register-art" aria-hidden="true">
          <span className="reg-key">4241</span>
          <span className="reg-name">DEXAMETASONA</span>
          <span className="reg-detail">Ampolleta · 2 ml</span>
          <span className="reg-spark"><ShieldCheck size={16} /> Aprende a tu ritmo</span>
        </div>
        <p className="auth-legal">Al crear tu cuenta aceptas usar el catálogo solo con fines de aprendizaje.</p>
      </section>

      <section className="auth-panel">
        <div className="auth-form-wrap">
          <Link to="/login" className="auth-back"><ArrowLeft size={16} /> Volver a iniciar sesión</Link>
          <span className="eyebrow">Nueva cuenta</span>
          <h2>Crea tu perfil</h2>
          <p className="auth-sub">Necesitas un código de invitación de tu administrador.</p>

          <form onSubmit={submit} className="auth-form">
            <label className="field">
              <span className="field-label">Código de invitación</span>
              <span className="input-wrap">
                <KeyRound size={17} />
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="MQ-XXXX-XXXX"
                  autoComplete="off"
                  required
                />
                {invite?.valid ? <CheckCircle2 size={17} className="input-status ok" /> : null}
                {invite && !invite.valid ? <XCircle size={17} className="input-status bad" /> : null}
              </span>
              {invite ? (
                <span className={`field-hint ${invite.valid ? "ok" : "bad"}`}>
                  {invite.valid ? `${invite.note || "Invitación válida"} · ${invite.remaining} uso(s) disponible(s)` : invite.problem}
                </span>
              ) : (
                <span className="field-hint">Pídelo a la persona administradora de tu equipo.</span>
              )}
            </label>

            <div className="field-grid">
              <label className="field">
                <span className="field-label">Nombre</span>
                <span className="input-wrap">
                  <UserRound size={17} />
                  <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre y apellidos" autoComplete="name" required minLength={2} />
                </span>
              </label>
              <label className="field">
                <span className="field-label">Correo</span>
                <span className="input-wrap">
                  <Mail size={17} />
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tu@correo.mx" autoComplete="email" required />
                </span>
              </label>
            </div>

            <label className="field">
              <span className="field-label">Contraseña</span>
              <span className="input-wrap">
                <LockKeyhole size={17} />
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 8 caracteres"
                  autoComplete="new-password"
                  required
                  minLength={8}
                />
                <button type="button" className="input-action" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}>
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </span>
            </label>
            <label className="field">
              <span className="field-label">Confirmar contraseña</span>
              <span className="input-wrap">
                <LockKeyhole size={17} />
                <input
                  type={showPassword ? "text" : "password"}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="Repite tu contraseña"
                  autoComplete="new-password"
                  required
                />
              </span>
            </label>

            {error ? <div className="form-error" role="alert">{error}</div> : null}
            <Button type="submit" size="lg" full loading={loading} icon={<ArrowRight size={18} />}>
              Crear mi cuenta
            </Button>
          </form>

          <p className="auth-switch">
            ¿Ya tienes cuenta? <Link to="/login">Inicia sesión</Link>
          </p>
        </div>
      </section>
    </div>
  );
}
